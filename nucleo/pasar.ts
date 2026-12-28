import {and, eq, inArray, sql} from 'drizzle-orm';
import {bloqueos, operaciones, tareas, usuarioAreas} from '../lib/db/schema.ts';
import {cuando} from '../lib/fechas.ts';
import {directorio, type Persona} from './avisos.ts';
import {registrar} from './bitacora.ts';
import {comoTorre, empresaDe, enTransaccion, ErrorNucleo, idActor, operacionDe, type Ctx, type Operacion} from './ctx.ts';
import {ENCARGO, esEncargo} from './reglas.ts';
import {abierta, bloquear, dar, quienResponde, resolver, type Tarea} from './tareas.ts';

// Pasar algo de una mano a otra, como pasa en la vida real: «no puedo», «que vaya Nelly», «yo pensé que ya había subido».
// Una sola ley: quien dijo «yo voy» la tiene hasta que otra persona diga «yo voy». «Le dije a fulano» no suelta a nadie, y siempre hay un nombre.

const MIN = 60_000;
/** Lo que se dice cuando ya no queda nadie en turno a quien preguntarle. Con esto decide Gerencia. */
export const NADIE = 'Nadie puede ahora';
/** Si no llegó, hay al menos este rato para ir a ver. */
const OTRA_VEZ_MIN = 15;
const corto = (nombre: string) => nombre.split(' ')[0];
const esRutina = (op: Pick<Operacion, 'origen'>) => Boolean(op.origen?.startsWith('rutina:'));

/** Quién va: en turno en el área y sin haber dicho que no. Primero quien tiene menos entre manos; a igual carga, quien cubre menos áreas. */
export async function quienPuede(tx: Ctx, areaId: string, menos: string[] = []): Promise<string | null> {
  return (await enOrden(tx, areaId, menos))[0]?.id ?? null;
}

async function enOrden(tx: Ctx, areaId: string, menos: string[]): Promise<Persona[]> {
  const dentro = (await directorio(tx)).area(areaId).filter((p) => p.enTurno && p.perfil === 'empleado' && !menos.includes(p.id));
  if (dentro.length < 2) return dentro;
  const ids = dentro.map((p) => p.id);
  const [carga, cubre] = await Promise.all([
    tx.db.select({id: tareas.tomadaPor, n: sql<number>`count(*)::int`}).from(tareas)
      .where(and(eq(tareas.empresaId, tx.empresaId), inArray(tareas.tomadaPor, ids), inArray(tareas.estado, ['pendiente', 'en_proceso', 'reconfirmar', 'bloqueada']))).groupBy(tareas.tomadaPor),
    // Antes quien es de esa área nada más: a quien cubre varias se le necesita en las otras.
    tx.db.select({id: usuarioAreas.usuarioId, n: sql<number>`count(*)::int`}).from(usuarioAreas).where(inArray(usuarioAreas.usuarioId, ids)).groupBy(usuarioAreas.usuarioId),
  ]);
  const de = (id: string) => carga.find((c) => c.id === id)?.n ?? 0;
  const varias = (id: string) => cubre.find((c) => c.id === id)?.n ?? 1;
  return [...dentro].sort((a, b) => de(a.id) - de(b.id) || varias(a.id) - varias(b.id) || a.nombre.localeCompare(b.nombre));
}

/** A quién no hay que preguntarle: quien ya dijo que no, quien la tiene ahora y quien la pidió. */
const menosDe = (t: Tarea, op: Operacion) => [...t.noPueden, ...[quienResponde(t)].filter((x) => x !== null), ...(esEncargo(op) ? [op.creadoPor] : [])];

/** Torre le pregunta a una persona, no al aire. Nulo: no queda nadie en turno. */
export async function ofrecer(tx: Ctx, t: Tarea, op: Operacion): Promise<Persona | null> {
  const [p] = await enOrden(tx, t.areaId, menosDe(t, op));
  if (!p) return null;
  const {zonaHoraria} = await empresaDe(tx);
  await dar(comoTorre(tx), [t], p, {
    titulo: !esEncargo(op) || esRutina(op) ? `Te toca «${t.titulo}»` : `${corto(op.cliente)} necesita «${t.titulo}»`,
    texto: `${esEncargo(op) ? '' : `Para «${op.titulo}». `}Es para ${cuando(t.venceEn, tx.ahora, zonaHoraria)}. ¿Vas tú?`,
  });
  return p;
}

/** La puso Gerencia en manos de esta persona, que todavía no contesta: si no puede, vuelve a decidir Gerencia. */
export const porGerencia = (quien: Awaited<ReturnType<typeof directorio>>, t: Tarea) => !t.tomadaEn && t.asignadaPor !== null && ['gerencia', 'dueno'].includes(quien.una(t.asignadaPor)[0]?.perfil ?? '');

/** Una orden suelta que se quedó sin nadie: porque llegó su hora, porque alguien salió de turno o porque recién hay gente. */
export async function buscar(tx: Ctx, t: Tarea, op: Operacion): Promise<void> {
  if (await ofrecer(tx, t, op)) return;
  if (t.sigueCon || t.noPueden.length) await decideGerencia(tx, t, op.creadoPor, NADIE);
}

/** Quienes están en turno en cada área y podrían ir en lugar de esta persona, primero quien tiene menos cosas. */
export async function companeros(ctx: Ctx, areaIds: string[]): Promise<Map<string, {id: string; nombre: string}[]>> {
  const yo = idActor(ctx);
  return new Map(await Promise.all([...new Set(areaIds)].map(async (a): Promise<[string, {id: string; nombre: string}[]]> => [a, (await enOrden(ctx, a, [yo])).map(({id, nombre}) => ({id, nombre}))])));
}

/** «No puedo»: Torre le pregunta a quien esta persona propuso o busca a otra. Si ya había dicho que iba, sigue siendo suya hasta que otra diga que sí. */
export async function pasar(ctx: Ctx, id: string, a: string | null = null): Promise<{pregunta: string | null; sigue: boolean}> {
  return enTransaccion(ctx, async (tx) => {
    const yo = idActor(tx);
    const t = await abierta(tx, id);
    if (t.estado === 'bloqueada') throw new ErrorNucleo('Gerencia ya lo está viendo.');
    const quien = await directorio(tx);
    if (t.tomadaPor && t.tomadaPor !== yo) throw new ErrorNucleo(`Eso ya lo tiene ${quien.una(t.tomadaPor)[0]?.nombre ?? 'otra persona'}.`);
    const op = await operacionDe(tx, t.operacionId);
    const deGerencia = porGerencia(quien, t);
    const p = a ? quien.una(a)[0] : null;
    if (a) {
      if (!p || p.perfil !== 'empleado' || !p.areaIds.includes(t.areaId)) throw new ErrorNucleo('Esa persona no es de esta área.');
      if (!p.enTurno) throw new ErrorNucleo(`${corto(p.nombre)} ya salió.`);
      if (p.id === yo || t.noPueden.includes(p.id)) throw new ErrorNucleo(`${corto(p.nombre)} ya dijo que no puede.`);
    }
    const suelta = {sigueCon: quienResponde(t), noPueden: [...new Set([...t.noPueden, yo])], tomadaPor: null, tomadaEn: null, asignadaPor: null, prometeEn: null, estado: t.estado === 'reconfirmar' ? 'reconfirmar' as const : 'pendiente' as const};
    await tx.db.update(tareas).set(suelta).where(eq(tareas.id, id));
    Object.assign(t, suelta);
    await registrar(tx, {accion: 'tarea_pasada', operacionId: t.operacionId, tareaId: id, detalle: {titulo: t.titulo, a: p?.nombre}});
    const {zonaHoraria} = await empresaDe(tx);
    if (p) await dar(tx, [t], p, {titulo: `${corto(tx.actor.nombre)} no puede con «${t.titulo}»`, texto: `Pensó en ti. Es para ${cuando(t.venceEn, tx.ahora, zonaHoraria)}. ¿Vas tú?`});
    // A quien escogió Gerencia no se le cambia por otra persona: vuelve a decidir quien la escogió.
    const sigue = p ?? (deGerencia ? null : await ofrecer(tx, t, op));
    if (!sigue) await decideGerencia(tx, t, esEncargo(op) ? op.creadoPor : yo, deGerencia ? `${corto(tx.actor.nombre)} no puede ahora` : NADIE);
    return {pregunta: sigue?.nombre ?? null, sigue: t.sigueCon === yo};
  });
}

/** Ya no queda a quién preguntarle: queda parada y a la vista de Gerencia, con quien espera la respuesta. */
async function decideGerencia(tx: Ctx, t: Tarea, espera: string, motivo: string) {
  await tx.db.update(tareas).set({estado: 'bloqueada', tomadaPor: null, tomadaEn: null, asignadaPor: null, respuestaEn: tx.ahora}).where(eq(tareas.id, t.id));
  await bloquear(tx, t.id, motivo, null, {espera});
  await registrar(comoTorre(tx), {accion: 'tarea_sin_quien', operacionId: t.operacionId, tareaId: t.id, detalle: {titulo: t.titulo, motivo}});
}

/** No contestó después de insistirle. Torre sigue con otra persona, si la hay. Falso: no hay más, y que lo sepa Gerencia. */
export async function noContesta(tx: Ctx, t: Tarea, op: Operacion, callo: Persona): Promise<boolean> {
  const con: Tarea = {...t, sigueCon: quienResponde(t), noPueden: [...new Set([...t.noPueden, callo.id])]};
  if (!(await enOrden(tx, t.areaId, menosDe(con, op))).length) return false;
  const cambia = {sigueCon: con.sigueCon, noPueden: con.noPueden};
  await tx.db.update(tareas).set(cambia).where(eq(tareas.id, t.id));
  Object.assign(t, cambia);
  await registrar(tx, {accion: 'tarea_callada', operacionId: t.operacionId, tareaId: t.id, detalle: {titulo: t.titulo, a: callo.nombre}});
  await ofrecer(tx, t, op);
  return true;
}

/** Gerencia tampoco contestó: Torre vuelve a preguntarles a todos, una sola vez. Alguien pudo haberse desocupado. */
export async function otraRonda(tx: Ctx, t: Tarea, op: Operacion): Promise<boolean> {
  const veces = await tx.db.select({id: bloqueos.id}).from(bloqueos).where(and(eq(bloqueos.tareaId, t.id), eq(bloqueos.sinQuien, true)));
  if (veces.length !== 1 || !(await enOrden(tx, t.areaId, menosDe({...t, noPueden: [], sigueCon: null}, op))).length) return false;
  await resolver(tx, t.id, 'Torre volvió a preguntar');
  const limpia = {estado: 'pendiente' as const, noPueden: [], sigueCon: null};
  await tx.db.update(tareas).set(limpia).where(eq(tareas.id, t.id));
  await ofrecer(tx, Object.assign(t, limpia), op);
  return true;
}

// ---------- quien lo pidió ----------

async function miPedido(tx: Ctx, operacionId: string) {
  const [x] = await tx.db.select({op: operaciones, t: tareas}).from(operaciones).innerJoin(tareas, eq(tareas.operacionId, operaciones.id))
    .where(and(eq(operaciones.empresaId, tx.empresaId), eq(operaciones.id, operacionId), eq(operaciones.clase, ENCARGO), eq(operaciones.creadoPor, idActor(tx))));
  if (!x) throw new ErrorNucleo('Eso no lo pediste tú.');
  return x;
}

/** «Sí, gracias»: llegó, o ya se enteró de que no se puede. Sale de su pantalla. */
export async function recibir(ctx: Ctx, operacionId: string): Promise<void> {
  await enTransaccion(ctx, async (tx) => {
    const {op, t} = await miPedido(tx, operacionId);
    if (op.estado === 'confirmada' || t.recibidaEn) return;
    await tx.db.update(tareas).set({recibidaEn: tx.ahora}).where(eq(tareas.id, t.id));
    await registrar(tx, {accion: 'pedido_recibido', operacionId, tareaId: t.id, detalle: {titulo: op.titulo}});
  });
}

/** «No ha llegado»: vuelve a quien dijo que ya estaba. A la segunda, lo ve Gerencia. */
export async function noLlego(ctx: Ctx, operacionId: string): Promise<{va: string | null}> {
  return enTransaccion(ctx, async (tx) => {
    const {op, t} = await miPedido(tx, operacionId);
    if (op.estado !== 'cerrada' || t.estado !== 'verificada') throw new ErrorNucleo('Eso todavía está en camino.');
    const quien = await directorio(tx);
    const [hizo] = quien.una(t.cerradaPor!);
    const minimo = new Date(tx.ahora.getTime() + OTRA_VEZ_MIN * MIN);
    const cambios = {
      estado: 'reconfirmar' as const, reclamos: t.reclamos + 1, cerradaPor: null, cerradaEn: null, revisadaPor: null, revisadaEn: null, recibidaEn: null, tomadaPor: null, tomadaEn: null, asignadaPor: null,
      sigueCon: null, noPueden: [], prometeEn: null, preguntaEn: null, respuestaEn: null, nota: null, venceEn: t.venceEn > minimo ? t.venceEn : minimo,
    };
    await tx.db.update(operaciones).set({estado: 'confirmada'}).where(eq(operaciones.id, op.id));
    await tx.db.update(tareas).set(cambios).where(eq(tareas.id, t.id));
    Object.assign(t, cambios);
    await registrar(tx, {accion: 'tarea_reclamada', operacionId, tareaId: t.id, detalle: {titulo: op.titulo}});
    if (t.reclamos > 1) {
      await decideGerencia(tx, t, op.creadoPor, 'Dijeron que ya estaba, pero no ha llegado');
      return {va: null};
    }
    if (hizo?.perfil === 'empleado' && hizo.enTurno) {
      await dar(comoTorre(tx), [t], hizo, {titulo: `${corto(tx.actor.nombre)} dice que no ha llegado`, texto: `«${t.titulo}». ¿Vas a ver?`});
      return {va: hizo.nombre};
    }
    return {va: (await ofrecer(tx, t, op))?.nombre ?? null};
  });
}
