import {and, eq, inArray, isNull, lt, lte, notInArray, sql} from 'drizzle-orm';
import type {Db} from '../lib/db/index.ts';
import {hashClave, hashToken, pinNuevo, tokenNuevo, verificarClave} from '../lib/auth/clave.ts';
import type {Token} from '../lib/auth/sesion.ts';
import {areas, empresas, enlacesMagicos, pushSuscripciones, tareas, turnos, usuarioAreas, usuarios, type Perfil} from '../lib/db/schema.ts';
import {directorio} from './avisos.ts';
import {registrar} from './bitacora.ts';
import {enTransaccion, ErrorNucleo, exigirPerfil, idActor, type Ctx} from './ctx.ts';
import {dejarAlRelevo} from './tareas.ts';

export type Usuario = typeof usuarios.$inferSelect;

const DIA = 86_400_000;
const MAX_FALLOS = 5;
const BLOQUEO_MS = 15 * 60_000;
export const DURACION_MS: Record<Perfil, number> = {dueno: DIA / 2, gerencia: DIA / 2, empleado: 30 * DIA};

/** «Pepe », «PEPE» y «pepe» son la misma persona; «099 123 4567» y «0991234567», también. */
const normal = (s: string) => s.trim().toLowerCase().replace(/[\s-]+/g, '');

// ---------- entrada ----------

/** Cuenta el intento antes de verificar: mil intentos a la vez tampoco pasan de cinco. */
export async function intentar(db: Db, u: Usuario | undefined, secreto: string, hash: string | null | undefined, error: string, ahora: Date): Promise<Usuario> {
  if (!u?.activo) {
    await verificarClave(secreto, null);
    throw new ErrorNucleo(error);
  }
  await db.update(usuarios).set({fallos: 0, bloqueadoHasta: null}).where(and(eq(usuarios.id, u.id), lte(usuarios.bloqueadoHasta, ahora)));
  const hasta = new Date(ahora.getTime() + BLOQUEO_MS).toISOString();
  const [cuenta] = await db.update(usuarios).set({
    fallos: sql`${usuarios.fallos} + 1`,
    bloqueadoHasta: sql`case when ${usuarios.fallos} + 1 >= ${MAX_FALLOS} then ${hasta}::timestamptz end`,
  }).where(and(eq(usuarios.id, u.id), isNull(usuarios.bloqueadoHasta))).returning({id: usuarios.id});
  if (!cuenta) throw new ErrorNucleo('Por seguridad, espera 15 minutos o pide un PIN nuevo a Gerencia.');
  if (!(await verificarClave(secreto, hash))) throw new ErrorNucleo(error);
  const [dentro] = await db.update(usuarios).set({fallos: 0, bloqueadoHasta: null}).where(eq(usuarios.id, u.id)).returning();
  return dentro;
}

export async function entrarConPin(db: Db, e: {codigo: string; usuario: string; pin: string}, ahora: Date): Promise<Usuario> {
  const [fila] = await db.select({u: usuarios}).from(usuarios).innerJoin(empresas, eq(empresas.id, usuarios.empresaId))
    .where(and(eq(empresas.codigo, normal(e.codigo)), eq(usuarios.usuario, normal(e.usuario)), eq(usuarios.perfil, 'empleado')));
  return intentar(db, fila?.u, e.pin, fila?.u.pinHash, 'Usuario o PIN incorrecto.', ahora);
}

export async function entrarConClave(db: Db, correo: string, clave: string, ahora: Date): Promise<Usuario> {
  const [u] = await db.select().from(usuarios).where(eq(usuarios.correo, correo.trim().toLowerCase()));
  return intentar(db, u, clave, u?.claveHash, 'Correo o clave incorrecta.', ahora);
}

export async function usarEnlace(db: Db, token: string, ahora: Date): Promise<Usuario> {
  const [e] = await db.update(enlacesMagicos).set({usadoEn: ahora})
    .where(and(eq(enlacesMagicos.tokenHash, hashToken(token)), isNull(enlacesMagicos.usadoEn), sql`${enlacesMagicos.expiraEn} > ${ahora.toISOString()}::timestamptz`))
    .returning();
  const [u] = e ? await db.select().from(usuarios).where(eq(usuarios.id, e.usuarioId)) : [];
  if (!u?.activo) throw new ErrorNucleo('Este enlace ya no sirve. Pide uno nuevo a Gerencia.');
  return u;
}

/** La persona de una sesión, o null si venció, la dieron de baja o le cambiaron el PIN. */
export async function usuarioDeSesion(db: Db, t: Token | null, ahora: Date): Promise<Usuario | null> {
  if (!t) return null;
  const [u] = await db.select().from(usuarios).where(eq(usuarios.id, t.uid));
  if (!u?.activo || u.sesionVersion !== t.v || ahora.getTime() - t.iat > DURACION_MS[u.perfil]) return null;
  return u;
}

// ---------- administración del equipo ----------

async function empleadoDe(tx: Ctx, id: string): Promise<Usuario> {
  const [u] = await tx.db.select().from(usuarios).where(and(eq(usuarios.empresaId, tx.empresaId), eq(usuarios.id, id), eq(usuarios.perfil, 'empleado')));
  if (!u) throw new ErrorNucleo('Esa persona no existe.');
  return u;
}

export async function crearEmpleado(ctx: Ctx, n: {nombre: string; usuario: string; areaIds: string[]}): Promise<{id: string; pin: string}> {
  exigirPerfil(ctx, 'gerencia', 'dueno');
  const nombre = n.nombre.trim();
  const usuario = normal(n.usuario);
  const areaIds = [...new Set(n.areaIds)];
  if (!nombre || !usuario) throw new ErrorNucleo('Escribe el nombre y un usuario corto o teléfono.');
  if (!areaIds.length) throw new ErrorNucleo('Elige al menos un área.');
  const pin = pinNuevo();
  const pinHash = await hashClave(pin);
  return enTransaccion(ctx, async (tx) => {
    const [otro] = await tx.db.select().from(usuarios).where(and(eq(usuarios.empresaId, tx.empresaId), eq(usuarios.usuario, usuario)));
    if (otro) throw new ErrorNucleo(`El usuario «${usuario}» ya lo usa ${otro.nombre}.`);
    const propias = await tx.db.select().from(areas).where(and(eq(areas.empresaId, tx.empresaId), inArray(areas.id, areaIds)));
    if (propias.length !== areaIds.length) throw new ErrorNucleo('Una de las áreas no existe.');
    const [u] = await tx.db.insert(usuarios).values({empresaId: tx.empresaId, nombre, usuario, pinHash, perfil: 'empleado'}).returning({id: usuarios.id});
    await tx.db.insert(usuarioAreas).values(areaIds.map((areaId) => ({empresaId: tx.empresaId, usuarioId: u.id, areaId})));
    await registrar(tx, {accion: 'empleado_creado', detalle: {nombre, areas: propias.map((a) => a.nombre)}});
    return {id: u.id, pin};
  });
}

/** PIN nuevo: desbloquea la cuenta y cierra las sesiones abiertas. */
export async function nuevoPin(ctx: Ctx, id: string): Promise<string> {
  exigirPerfil(ctx, 'gerencia', 'dueno');
  const pin = pinNuevo();
  const pinHash = await hashClave(pin);
  await enTransaccion(ctx, async (tx) => {
    const u = await empleadoDe(tx, id);
    await tx.db.update(usuarios).set({pinHash, fallos: 0, bloqueadoHasta: null, sesionVersion: u.sesionVersion + 1}).where(eq(usuarios.id, id));
    await registrar(tx, {accion: 'pin_renovado', detalle: {nombre: u.nombre}});
  });
  return pin;
}

export async function crearEnlace(ctx: Ctx, id: string): Promise<string> {
  exigirPerfil(ctx, 'gerencia', 'dueno');
  const token = tokenNuevo();
  await enTransaccion(ctx, async (tx) => {
    const u = await empleadoDe(tx, id);
    if (!u.activo) throw new ErrorNucleo('Esa persona está dada de baja.');
    await tx.db.insert(enlacesMagicos).values({empresaId: tx.empresaId, usuarioId: id, tokenHash: hashToken(token), expiraEn: new Date(tx.ahora.getTime() + DIA)});
    await registrar(tx, {accion: 'enlace_creado', detalle: {nombre: u.nombre}});
  });
  return token;
}

/** Quien deja de estar en el equipo suelta su turno, sus tareas, sus enlaces y sus teléfonos. */
export async function soltar(tx: Ctx, u: {id: string; nombre: string}): Promise<void> {
  await tx.db.update(turnos).set({fin: tx.ahora}).where(and(eq(turnos.usuarioId, u.id), isNull(turnos.fin)));
  await dejarAlRelevo(tx, u, null, Infinity);
  await tx.db.delete(enlacesMagicos).where(eq(enlacesMagicos.usuarioId, u.id));
  await tx.db.delete(pushSuscripciones).where(eq(pushSuscripciones.usuarioId, u.id));
}

/** Qué áreas cubre cada quien. Lo que ya tiene a su cargo sigue siendo suyo hasta que lo termine o lo deje. */
export async function cambiarAreas(ctx: Ctx, id: string, areaIds: string[]): Promise<void> {
  exigirPerfil(ctx, 'gerencia', 'dueno');
  const ids = [...new Set(areaIds)];
  if (!ids.length) throw new ErrorNucleo('Elige al menos un área.');
  await enTransaccion(ctx, async (tx) => {
    const u = await empleadoDe(tx, id);
    const propias = await tx.db.select().from(areas).where(and(eq(areas.empresaId, tx.empresaId), eq(areas.activa, true), inArray(areas.id, ids)));
    if (propias.length !== ids.length) throw new ErrorNucleo('Una de las áreas no existe.');
    await tx.db.delete(usuarioAreas).where(eq(usuarioAreas.usuarioId, id));
    await tx.db.insert(usuarioAreas).values(ids.map((areaId) => ({empresaId: tx.empresaId, usuarioId: id, areaId})));
    await registrar(tx, {accion: 'areas_cambiadas', detalle: {nombre: u.nombre, areas: propias.map((a) => a.nombre)}});
  });
}

export async function cambiarActivo(ctx: Ctx, id: string, activo: boolean): Promise<void> {
  exigirPerfil(ctx, 'gerencia', 'dueno');
  await enTransaccion(ctx, async (tx) => {
    const u = await empleadoDe(tx, id);
    await tx.db.update(usuarios).set({activo, sesionVersion: u.sesionVersion + 1}).where(eq(usuarios.id, id));
    if (!activo) await soltar(tx, u);
    await registrar(tx, {accion: activo ? 'empleado_reactivado' : 'empleado_de_baja', detalle: {nombre: u.nombre}});
  });
}

/** Entrar enciende los avisos del área. Salir deja lo pendiente al relevo, con la nota que la persona quiera dejar. */
export async function marcarTurno(ctx: Ctx, entra: boolean, nota: string | null = null): Promise<void> {
  const usuarioId = idActor(ctx);
  await enTransaccion(ctx, async (tx) => {
    const [abierto] = await tx.db.select().from(turnos).where(and(eq(turnos.usuarioId, usuarioId), isNull(turnos.fin)));
    if (Boolean(abierto) === entra) return;
    if (entra) {
      // Lo que se preguntó cuando no había nadie no cuenta como silencio de quien acaba de llegar.
      const quien = await directorio(tx);
      const [yo] = quien.una(usuarioId);
      const solas = yo.areaIds.filter((a) => !quien.cubierta(a));
      if (solas.length) {
        await tx.db.update(tareas).set({preguntaEn: tx.ahora}).where(and(
          eq(tareas.empresaId, tx.empresaId), inArray(tareas.areaId, solas), isNull(tareas.tomadaPor), notInArray(tareas.estado, ['verificada', 'cancelada', 'bloqueada']), lt(tareas.preguntaEn, tx.ahora),
        ));
      }
      await tx.db.insert(turnos).values({empresaId: tx.empresaId, usuarioId, inicio: tx.ahora});
    } else {
      await tx.db.update(turnos).set({fin: tx.ahora}).where(eq(turnos.id, abierto.id));
      await dejarAlRelevo(tx, {id: usuarioId, nombre: tx.actor.nombre}, nota?.trim() || null);
    }
    await registrar(tx, {accion: entra ? 'turno_iniciado' : 'turno_terminado'});
  });
}
