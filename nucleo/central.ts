import {and, asc, eq} from 'drizzle-orm';
import type {Db} from '../lib/db/index.ts';
import {hashClave} from '../lib/auth/clave.ts';
import {areas, empresas, PERFILES, usuarioAreas, usuarios, type Perfil} from '../lib/db/schema.ts';
import {registrar} from './bitacora.ts';
import {enTransaccion, ErrorNucleo, type Ctx} from './ctx.ts';
import {intentar, soltar, type Usuario} from './personal.ts';

// La gente que se maneja desde la app central. Ella dice quién entra y con qué perfil; las áreas que cubre cada quien se deciden aquí.

export interface DeCentral {
  /** Cómo la conoce la Torre, si ya existe. */
  id?: string | null;
  /** Cómo la conoce la app central. */
  persona: string;
  nombre: string;
  correo?: string | null;
  rol: string;
  activo: boolean;
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** Una instalación conectada tiene una sola empresa. */
export async function ctxCentral(db: Db, nombre: string, ahora: Date): Promise<Ctx> {
  const [e] = await db.select({id: empresas.id}).from(empresas).orderBy(asc(empresas.creadoEn)).limit(1);
  if (!e) throw new Error('Todavía no hay una empresa instalada: falta EMPRESA_NOMBRE');
  return {db, empresaId: e.id, actor: {id: null, nombre, perfil: 'gerencia'}, ahora};
}

export const personalParaCentral = async (ctx: Ctx) =>
  (await ctx.db.select().from(usuarios).where(eq(usuarios.empresaId, ctx.empresaId)).orderBy(asc(usuarios.nombre)))
    .map((u) => ({id: u.id, nombre: u.nombre, correo: u.correo, rol: u.perfil, activo: u.activo}));

/** Un usuario corto a partir del nombre, para cuando la Torre deba funcionar sola. */
async function usuarioLibre(tx: Ctx, nombre: string): Promise<string> {
  const base = nombre.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9 ]/g, '').trim().split(/\s+/).slice(0, 2).join('') || 'persona';
  const usados = new Set((await tx.db.select({u: usuarios.usuario}).from(usuarios).where(eq(usuarios.empresaId, tx.empresaId))).map((x) => x.u));
  for (let i = 1; ; i++) if (!usados.has(i > 1 ? base + i : base)) return i > 1 ? base + i : base;
}

/**
 * Crea o cambia a alguien. Se puede repetir sin duplicar a nadie: la app central reintenta si la Torre estaba apagada.
 * `sugeridas`: las áreas de su puesto. Solo se usan si todavía no cubre ninguna; después manda lo que diga Gerencia.
 */
export async function guardarDeCentral(ctx: Ctx, p: DeCentral, sugeridas: string[] = []): Promise<{id: string; rol: string; activo: boolean}> {
  const {persona, activo} = p;
  const perfil = p.rol as Perfil;
  if (!persona || !PERFILES.includes(perfil) || typeof activo !== 'boolean') throw new ErrorNucleo('Ese rol no existe en Torre.');
  const nombre = String(p.nombre ?? '').trim().slice(0, 80);
  const correo = String(p.correo ?? '').trim().toLowerCase() || null;
  return enTransaccion(ctx, async (tx) => {
    const buscar = async (c: ReturnType<typeof eq>): Promise<Usuario | undefined> => (await tx.db.select().from(usuarios).where(and(eq(usuarios.empresaId, tx.empresaId), c)))[0];
    const u = (p.id && UUID.test(p.id) ? await buscar(eq(usuarios.id, p.id)) : undefined) ?? await buscar(eq(usuarios.central, persona));
    if (u?.central && u.central !== persona) throw new ErrorNucleo(`${u.nombre} en Torre ya está unida a otra persona.`);
    if (!u && !activo) return {id: p.id || persona, rol: perfil, activo};
    if (!u && !nombre) throw new ErrorNucleo('Falta el nombre.');
    if (correo && correo !== u?.correo) {
      const [otro] = await tx.db.select().from(usuarios).where(eq(usuarios.correo, correo));
      if (otro && otro.id !== u?.id) throw new ErrorNucleo(`En Torre, ese correo ya lo usa ${otro.nombre}.`);
    }

    let id = u?.id;
    if (!u) {
      [{id}] = await tx.db.insert(usuarios).values({empresaId: tx.empresaId, nombre, perfil, correo, central: persona, usuario: await usuarioLibre(tx, nombre)}).returning({id: usuarios.id});
      await registrar(tx, {accion: 'empleado_creado', detalle: {nombre, perfil}});
    } else {
      const otroPerfil = u.perfil !== perfil;
      // Al quitarle el acceso o bajar al equipo, su clave deja de existir: si vuelve a mandar, crea una nueva. También sirve si la olvidó.
      const sinClave = !activo || perfil === 'empleado';
      await tx.db.update(usuarios).set({
        perfil, activo, central: persona, nombre: nombre || u.nombre, correo: correo ?? u.correo,
        ...(sinClave && {claveHash: null}), ...((otroPerfil || u.activo !== activo) && {sesionVersion: u.sesionVersion + 1, fallos: 0, bloqueadoHasta: null}),
      }).where(eq(usuarios.id, u.id));
      if (u.activo && (!activo || otroPerfil)) await soltar(tx, u);
      // Quien pasa a mandar ya no recibe las preguntas de un área.
      if (perfil !== 'empleado') await tx.db.delete(usuarioAreas).where(eq(usuarioAreas.usuarioId, u.id));
      if (u.activo !== activo) await registrar(tx, {accion: activo ? 'empleado_reactivado' : 'empleado_de_baja', detalle: {nombre: u.nombre}});
      else if (otroPerfil) await registrar(tx, {accion: 'perfil_cambiado', detalle: {nombre: u.nombre, antes: u.perfil, ahora: perfil}});
    }

    if (activo && perfil === 'empleado' && !(await tx.db.select().from(usuarioAreas).where(eq(usuarioAreas.usuarioId, id!)).limit(1)).length) {
      const suyas = (await tx.db.select().from(areas).where(and(eq(areas.empresaId, tx.empresaId), eq(areas.activa, true)))).filter((a) => sugeridas.includes(a.clave));
      if (suyas.length) await tx.db.insert(usuarioAreas).values(suyas.map((a) => ({empresaId: tx.empresaId, usuarioId: id!, areaId: a.id})));
    }
    return {id: id!, rol: perfil, activo};
  });
}

/** Quien entra con un pase válido: su ficha, si sigue activa y es de las que maneja la app central. */
export async function deLaPuerta(db: Db, id: string): Promise<Usuario | null> {
  const [u] = UUID.test(id) ? await db.select().from(usuarios).where(eq(usuarios.id, id)) : [];
  return u?.activo && u.central ? u : null;
}

/** Gerencia y Dirección escriben además su clave. La primera vez, la crean. */
export async function confirmarClave(db: Db, id: string, clave: string, ahora: Date): Promise<Usuario> {
  const u = await deLaPuerta(db, id);
  if (!u || u.perfil === 'empleado') throw new ErrorNucleo('Vuelve a abrir Torre desde la app.');
  if (u.claveHash) return intentar(db, u, clave, u.claveHash, 'Esa no es tu clave.', ahora);
  if (clave.length < 6) throw new ErrorNucleo('Usa al menos 6 letras o números.');
  if (new Set(clave).size < 3) throw new ErrorNucleo('Esa clave es muy fácil de adivinar. Prueba con otra.');
  const claveHash = await hashClave(clave);
  return enTransaccion({db, empresaId: u.empresaId, actor: {id: u.id, nombre: u.nombre, perfil: u.perfil}, ahora}, async (tx) => {
    const [otra] = await tx.db.select().from(usuarios).where(eq(usuarios.id, u.id));
    if (otra.claveHash) throw new ErrorNucleo('Ya tienes una clave. Escribe esa.');
    const [listo] = await tx.db.update(usuarios).set({claveHash, fallos: 0, bloqueadoHasta: null}).where(eq(usuarios.id, u.id)).returning();
    await registrar(tx, {accion: 'clave_creada', detalle: {nombre: u.nombre}});
    return listo;
  });
}
