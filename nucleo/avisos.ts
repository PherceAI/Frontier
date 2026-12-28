import {and, asc, desc, eq, inArray, isNull, lt, lte, notInArray, or, sql} from 'drizzle-orm';
import type {Db} from '../lib/db/index.ts';
import {avisos, pushSuscripciones, tareas, turnos, usuarioAreas, usuarios, type Perfil} from '../lib/db/schema.ts';
import {aUtc, fechaLocal, horaLocal, sumarDias} from '../lib/fechas.ts';
import {registrar} from './bitacora.ts';
import {comoTorre, empresaDe, ErrorNucleo, idActor, type Ctx} from './ctx.ts';
import {enSilencio, SILENCIO} from './cumplimiento.ts';

// La cola de avisos. Todo aviso se ve dentro de la app; además, si la persona activó su teléfono, le llega como notificación.

const MIN = 60_000;
const DIA = 1440 * MIN;
/** Minutos hasta el siguiente intento. Después del cuarto, se queda solo dentro de la app. */
const REINTENTOS = [1, 5, 15, 15];

export interface Persona {
  id: string;
  nombre: string;
  perfil: Perfil;
  enTurno: boolean;
  areaIds: string[];
}

export async function directorio(tx: Ctx) {
  const [gente, cubren, dentro] = await Promise.all([
    tx.db.select().from(usuarios).where(and(eq(usuarios.empresaId, tx.empresaId), eq(usuarios.activo, true))).orderBy(asc(usuarios.nombre)),
    tx.db.select().from(usuarioAreas).where(eq(usuarioAreas.empresaId, tx.empresaId)),
    tx.db.select({id: turnos.usuarioId}).from(turnos).where(and(eq(turnos.empresaId, tx.empresaId), isNull(turnos.fin))),
  ]);
  const todos: Persona[] = gente.map((u) => ({
    id: u.id, nombre: u.nombre, perfil: u.perfil, enTurno: dentro.some((d) => d.id === u.id), areaIds: cubren.filter((c) => c.usuarioId === u.id).map((c) => c.areaId),
  }));
  const deArea = (areaId: string) => todos.filter((p) => p.areaIds.includes(areaId));
  return {
    jefes: (...perfiles: Perfil[]) => todos.filter((p) => perfiles.includes(p.perfil)),
    /** Quien está en turno en el área. Si no hay nadie, toda el área. */
    area: (areaId: string) => { const dentro = deArea(areaId).filter((p) => p.enTurno); return dentro.length ? dentro : deArea(areaId); },
    cubierta: (areaId: string) => deArea(areaId).some((p) => p.enTurno),
    una: (id: string) => todos.filter((p) => p.id === id),
  };
}

/** Cuándo le llega de verdad: de noche, a quien no está en turno le espera hasta la mañana. */
export function saleEn(ahora: Date, zona: string, nivel: number, enTurno: boolean): Date {
  if (nivel === 3 || enTurno || !enSilencio(ahora, zona)) return ahora;
  const hoy = fechaLocal(ahora, zona);
  return aUtc(horaLocal(ahora, zona) < SILENCIO.hasta ? hoy : sumarDias(hoy, 1), SILENCIO.hasta, zona)!;
}

export interface Mensaje {
  /** Identifica el hecho que se avisa: el mismo hecho llega una sola vez a cada persona. */
  clave: string;
  nivel: 1 | 2 | 3;
  titulo: string;
  texto: string;
  operacionId?: string;
  tareaIds?: string[];
  a: Persona[];
}

/** Pone el aviso en la cola y deja constancia de a quién se le avisó. Devuelve los nombres de quienes no lo tenían. */
export async function avisar(tx: Ctx, {a, clave, ...m}: Mensaje): Promise<string[]> {
  const para = a.filter((p) => p.id !== tx.actor.id);
  if (!para.length) return [];
  const {zonaHoraria} = await empresaDe(tx);
  const puestos = await tx.db.insert(avisos).values(para.map((p) => ({
    ...m, clave: `${clave}:${p.id}`, empresaId: tx.empresaId, usuarioId: p.id, creadoEn: tx.ahora, enviarDesde: saleEn(tx.ahora, zonaHoraria, m.nivel, p.enTurno),
  }))).onConflictDoNothing().returning({id: avisos.usuarioId});
  const nombres = para.filter((p) => puestos.some((x) => x.id === p.id)).map((p) => p.nombre);
  if (nombres.length) await registrar(comoTorre(tx), {accion: 'aviso_enviado', operacionId: m.operacionId, detalle: {titulo: m.titulo, nivel: m.nivel, a: nombres}});
  return nombres;
}

// ---------- reparto a los teléfonos ----------

export interface Carga {
  id: string;
  titulo: string;
  texto: string;
  ruta: string;
  nivel: number;
}
/** `muerta`: el teléfono ya no existe y se olvida. Si lanza un error, se reintenta. */
export type Enviar = (s: typeof pushSuscripciones.$inferSelect, carga: Carga) => Promise<'ok' | 'muerta'>;
/** Otro camino hasta la persona, para quien no recibe los avisos en la Torre sino en la app de la empresa. Falso: ahí tampoco tiene teléfono. */
export type EnviarPorOtro = (usuarioId: string, carga: Carga) => Promise<boolean>;

/**
 * Cada vuelta toma un aviso y, en el mismo paso, deja programado su reintento. Si el servidor se apaga a la mitad,
 * el aviso sale después. Si alcanzó a salir, el teléfono reconoce el mismo id y lo reemplaza en vez de repetirlo.
 */
export async function repartir(db: Db, enviar: Enviar, ahora: Date, porOtro?: EnviarPorOtro): Promise<number> {
  let enviados = 0;
  for (;;) {
    const [a] = await db.update(avisos).set({
      intentos: sql`${avisos.intentos} + 1`,
      enviarDesde: sql`${ahora.toISOString()}::timestamptz + (array[${sql.raw(REINTENTOS.join(','))}])[${avisos.intentos} + 1] * interval '1 minute'`,
    }).where(eq(avisos.id, db.select({id: avisos.id}).from(avisos)
      .where(and(isNull(avisos.enviadoEn), lte(avisos.enviarDesde, ahora), lt(avisos.intentos, REINTENTOS.length)))
      .orderBy(desc(avisos.nivel), asc(avisos.creadoEn)).limit(1).for('update', {skipLocked: true}))).returning();
    if (!a) return enviados;
    const listo = (error: string | null) => db.update(avisos).set({enviadoEn: ahora, error}).where(eq(avisos.id, a.id));

    // Una pregunta que ya se contestó mientras esperaba su hora no suena.
    const esPregunta = a.nivel === 1 || a.clave.startsWith('silencio:');
    const abiertas = a.tareaIds.length ? await db.select({id: tareas.id}).from(tareas).where(and(
      inArray(tareas.id, a.tareaIds), notInArray(tareas.estado, ['verificada', 'cancelada']), esPregunta ? or(isNull(tareas.respuestaEn), lte(tareas.respuestaEn, a.creadoEn)) : undefined,
    )).limit(1) : [true];
    if (a.leidoEn || !abiertas.length || ahora.getTime() - a.creadoEn.getTime() > DIA) { await listo('ya no hacía falta'); continue; }
    const [u] = await db.select().from(usuarios).where(and(eq(usuarios.id, a.usuarioId), eq(usuarios.activo, true)));
    if (!u) { await listo('ya no está en el equipo'); continue; }
    const carga: Carga = {id: a.id, titulo: a.titulo, texto: a.texto, nivel: a.nivel, ruta: u.perfil === 'empleado' ? '/turno' : a.operacionId ? `/panel/eventos/${a.operacionId}` : '/torre'};
    if (porOtro && u.central) {
      try {
        if (await porOtro(u.id, carga)) { await listo(null); enviados++; continue; }
      } catch (e) {
        await db.update(avisos).set({error: String((e as Error).message).slice(0, 200)}).where(eq(avisos.id, a.id));
        continue;
      }
    }
    const suyos = await db.select().from(pushSuscripciones).where(eq(pushSuscripciones.usuarioId, u.id));
    if (!suyos.length) { await listo('sin teléfono activado'); continue; }

    let llego = false;
    let error = 'el teléfono ya no existe';
    for (const s of suyos) {
      try {
        if (await enviar(s, carga) === 'ok') llego = true;
        else await db.delete(pushSuscripciones).where(eq(pushSuscripciones.endpoint, s.endpoint));
      } catch (e) {
        error = String((e as Error).message).slice(0, 200);
      }
    }
    if (llego) { await listo(null); enviados++; } else await db.update(avisos).set({error}).where(eq(avisos.id, a.id));
  }
}

// ---------- lo de cada persona ----------

export function misAvisos(ctx: Ctx) {
  return ctx.db.select({id: avisos.id, clave: avisos.clave, nivel: avisos.nivel, titulo: avisos.titulo, texto: avisos.texto, operacionId: avisos.operacionId, en: avisos.creadoEn, leidoEn: avisos.leidoEn}).from(avisos)
    .where(and(eq(avisos.empresaId, ctx.empresaId), eq(avisos.usuarioId, idActor(ctx)))).orderBy(desc(avisos.creadoEn)).limit(25);
}

export async function leerAvisos(ctx: Ctx) {
  await ctx.db.update(avisos).set({leidoEn: ctx.ahora}).where(and(eq(avisos.usuarioId, idActor(ctx)), isNull(avisos.leidoEn)));
}

/** Solo los servicios de notificaciones de Google, Apple, Mozilla y Microsoft: la app nunca escribe a una dirección cualquiera. */
const SERVICIOS = /^https:\/\/((fcm|android)\.googleapis\.com|jmt17\.google\.com|[\w.-]+\.(push\.apple\.com|push\.services\.mozilla\.com|notify\.windows\.com))\//;

/** Un teléfono es de la última persona que entró en él. */
export async function suscribir(ctx: Ctx, endpoint: string, claves: {p256dh: string; auth: string}) {
  if (!SERVICIOS.test(endpoint)) throw new ErrorNucleo('Este navegador no permite recibir avisos.');
  const fila = {empresaId: ctx.empresaId, usuarioId: idActor(ctx), claves, creadaEn: ctx.ahora};
  await ctx.db.insert(pushSuscripciones).values({endpoint, ...fila}).onConflictDoUpdate({target: pushSuscripciones.endpoint, set: fila});
}

export async function desuscribir(ctx: Ctx, endpoint: string) {
  await ctx.db.delete(pushSuscripciones).where(and(eq(pushSuscripciones.endpoint, endpoint), eq(pushSuscripciones.usuarioId, idActor(ctx))));
}
