import {and, asc, desc, eq, inArray, isNull, min, ne, sql} from 'drizzle-orm';
import {areas, bloqueos, operaciones, operacionVersiones, rutinas, tareas, usuarioAreas, usuarios, type Evidencia} from '../lib/db/schema.ts';
import {aUtc, diaSemana, fechaLocal, horaLocal, sumarDias} from '../lib/fechas.ts';
import {avisar, directorio} from './avisos.ts';
import {registrar} from './bitacora.ts';
import {empresaDe, enTransaccion, ErrorNucleo, exigirPerfil, idActor, type Ctx} from './ctx.ts';
import {ENCARGO} from './reglas.ts';
import {dar} from './tareas.ts';

// Órdenes sueltas y rutinas: lo del día a día que no nace de un evento. Una orden es una operación de una sola tarea,
// así que se toma, se pregunta, se insiste, se comprueba y pasa al relevo igual que todo lo demás.

const HORA = 3_600_000;
/** Una orden no se da por perdida al vencer: sigue a la vista hasta que alguien la termine o la retire. */
const A_LA_VISTA_H = 90 * 24;
const TITULO = 120;
export const PUNTOS_MAXIMO = 12;

export interface NuevoEncargo {
  titulo: string;
  detalle?: string | null;
  areaId: string;
  /** Alguien en particular. Vacío: quien esté en turno en el área. */
  usuarioId?: string | null;
  /** Desde cuándo se puede hacer. Ahora mismo si falta. */
  activaEn?: Date;
  venceEn: Date;
  evidencia?: Evidencia;
  cantidad?: number | null;
  unidad?: string | null;
  puntos?: string[];
  /** Urgente: si se atrasa o se traba, también lo sabe Dirección. */
  critica?: boolean;
  origen?: string | null;
}

const limpiarPuntos = (p: string[] = []) => [...new Set(p.map((x) => x.trim().slice(0, TITULO)).filter(Boolean))];

function validar(n: Pick<NuevoEncargo, 'titulo' | 'evidencia' | 'cantidad' | 'unidad'> & {puntos: string[]}) {
  if (!n.titulo) throw new ErrorNucleo('Escribe qué hay que hacer.');
  if (n.titulo.length > TITULO) throw new ErrorNucleo('Dilo más corto y deja los detalles abajo.');
  if (n.puntos.length > PUNTOS_MAXIMO) throw new ErrorNucleo(`Son muchos pasos. Deja hasta ${PUNTOS_MAXIMO}.`);
  if (n.evidencia === 'numero' && (!Number.isInteger(n.cantidad) || n.cantidad! < 1 || !n.unidad?.trim())) throw new ErrorNucleo('Di cuántos hay que contar y de qué.');
}

/** Lo crea dentro de una transacción que ya está abierta. `pide`: quién lo pide, con sus palabras. */
export async function crearEncargo(tx: Ctx, n: NuevoEncargo, creadoPor: string, pide: string): Promise<{id: string; tareaId: string; a: string | null}> {
  const titulo = n.titulo.trim();
  const puntos = limpiarPuntos(n.puntos);
  const activaEn = n.activaEn && n.activaEn > tx.ahora ? n.activaEn : tx.ahora;
  validar({...n, titulo, puntos});
  if (n.venceEn <= activaEn) throw new ErrorNucleo('Esa hora ya pasó.');
  const [area] = await tx.db.select().from(areas).where(and(eq(areas.empresaId, tx.empresaId), eq(areas.id, n.areaId), eq(areas.activa, true)));
  if (!area) throw new ErrorNucleo('Elige un área.');
  if (n.origen) {
    const [ya] = await tx.db.select({quien: usuarios.nombre}).from(operaciones).innerJoin(tareas, eq(tareas.operacionId, operaciones.id)).leftJoin(usuarios, eq(usuarios.id, tareas.tomadaPor))
      .where(and(eq(operaciones.empresaId, tx.empresaId), eq(operaciones.origen, n.origen), eq(operaciones.estado, 'confirmada')));
    if (ya) throw new ErrorNucleo(ya.quien ? `Eso ya lo tiene ${ya.quien}.` : 'Eso ya está encargado.');
  }
  // Van con número negativo: los expedientes de los eventos conservan su cuenta seguida.
  const [{menor}] = await tx.db.select({menor: min(operaciones.numero)}).from(operaciones).where(eq(operaciones.empresaId, tx.empresaId));
  const fin = new Date(n.venceEn.getTime() + A_LA_VISTA_H * HORA);
  const [op] = await tx.db.insert(operaciones).values({
    empresaId: tx.empresaId, numero: Math.min(0, menor ?? 0) - 1, clase: ENCARGO, titulo, cliente: pide, inicio: n.venceEn, fin, cantidad: 1, estado: 'confirmada', confirmadaEn: tx.ahora,
    origen: n.origen ?? null, creadoPor, creadoEn: tx.ahora,
  }).returning();
  const detalle = n.detalle?.trim() || null;
  await tx.db.insert(operacionVersiones).values({
    empresaId: tx.empresaId, operacionId: op.id, version: 1, creadoPor, creadoEn: tx.ahora,
    datos: {clase: ENCARGO, titulo, cliente: pide, contacto: null, inicio: n.venceEn.toISOString(), fin: fin.toISOString(), cantidad: 1, totalCentavos: 0, recursos: [], montaje: null, notas: detalle, items: []},
  });
  const evidencia = n.evidencia ?? 'confirmacion';
  const [t] = await tx.db.insert(tareas).values({
    empresaId: tx.empresaId, operacionId: op.id, areaId: area.id, clave: ENCARGO, titulo, detalle, evidencia, puntos, critica: n.critica ?? false,
    cantidadRequerida: evidencia === 'numero' ? n.cantidad! : null, unidad: evidencia === 'numero' ? n.unidad!.trim() : null, activaEn, venceEn: n.venceEn,
  }).returning();
  await registrar(tx, {accion: 'encargo_creado', operacionId: op.id, tareaId: t.id, detalle: {titulo, area: area.nombre, rutina: n.origen?.startsWith('rutina:') || undefined, urgente: n.critica || undefined}});
  let a: string | null = null;
  if (n.usuarioId) {
    const [p] = (await directorio(tx)).una(n.usuarioId);
    if (!p || p.perfil !== 'empleado') throw new ErrorNucleo('Esa persona no está en el equipo.');
    await dar(tx, [t], p);
    a = p.nombre;
  }
  return {id: op.id, tareaId: t.id, a};
}

/** Gerencia le encarga algo a una persona o a un área. Cualquiera del equipo puede pedirle algo a otra área, sin escoger a quién. */
export async function encargar(ctx: Ctx, n: NuevoEncargo): Promise<{id: string; tareaId: string; a: string | null}> {
  if (ctx.actor.perfil === 'empleado' && n.usuarioId) throw new ErrorNucleo('Pídeselo al área. Torre busca quién lo hace.');
  return enTransaccion(ctx, (tx) => crearEncargo(tx, n, idActor(tx), tx.actor.nombre));
}

/** Ya no hace falta. La retira quien la pidió o quien manda. */
export async function retirar(ctx: Ctx, operacionId: string): Promise<void> {
  await enTransaccion(ctx, async (tx) => {
    const [x] = await tx.db.select({op: operaciones, t: tareas}).from(operaciones).innerJoin(tareas, eq(tareas.operacionId, operaciones.id))
      .where(and(eq(operaciones.empresaId, tx.empresaId), eq(operaciones.id, operacionId), eq(operaciones.clase, ENCARGO)));
    if (!x) throw new ErrorNucleo('Esa orden no existe.');
    if (tx.actor.perfil === 'empleado' && x.op.creadoPor !== idActor(tx)) throw new ErrorNucleo('Solo la retira quien la pidió.');
    if (x.op.estado !== 'confirmada') throw new ErrorNucleo('Esa orden ya está cerrada.');
    await tx.db.update(operaciones).set({estado: 'cancelada'}).where(eq(operaciones.id, operacionId));
    await tx.db.update(tareas).set({estado: 'cancelada', porRevisar: false}).where(eq(tareas.id, x.t.id));
    await tx.db.update(bloqueos).set({resueltoPor: idActor(tx), resueltoEn: tx.ahora, solucion: 'Ya no hace falta'}).where(and(eq(bloqueos.tareaId, x.t.id), isNull(bloqueos.resueltoEn)));
    await registrar(tx, {accion: 'encargo_retirado', operacionId, tareaId: x.t.id, detalle: {titulo: x.op.titulo}});
    if (x.t.activaEn > tx.ahora) return;
    const quien = await directorio(tx);
    await avisar(tx, {
      clave: `retirado:${operacionId}`, nivel: 1, operacionId, titulo: `Ya no hace falta «${x.op.titulo}»`, texto: `${tx.actor.nombre.split(' ')[0]} la retiró. Gracias.`,
      a: x.t.tomadaPor ? quien.una(x.t.tomadaPor) : quien.area(x.t.areaId),
    });
  });
}

// ---------- rutinas ----------

export interface NuevaRutina {
  id?: string;
  titulo: string;
  detalle?: string | null;
  areaId: string;
  usuarioId?: string | null;
  evidencia: 'confirmacion' | 'foto';
  puntos?: string[];
  critica?: boolean;
  /** 0 es domingo. */
  dias: number[];
  desde: string;
  hasta: string;
}

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

export async function guardarRutina(ctx: Ctx, n: NuevaRutina): Promise<string> {
  exigirPerfil(ctx, 'gerencia', 'dueno');
  const titulo = n.titulo.trim();
  const puntos = limpiarPuntos(n.puntos);
  const dias = [...new Set(n.dias)].filter((d) => Number.isInteger(d) && d >= 0 && d <= 6).sort();
  validar({titulo, puntos, evidencia: n.evidencia});
  if (!dias.length) throw new ErrorNucleo('Elige qué días toca.');
  if (!HHMM.test(n.desde) || !HHMM.test(n.hasta) || n.desde === n.hasta) throw new ErrorNucleo('Revisa desde qué hora y hasta qué hora.');
  return enTransaccion(ctx, async (tx) => {
    const [area] = await tx.db.select().from(areas).where(and(eq(areas.empresaId, tx.empresaId), eq(areas.id, n.areaId), eq(areas.activa, true)));
    if (!area) throw new ErrorNucleo('Elige un área.');
    if (n.usuarioId && (await directorio(tx)).una(n.usuarioId)[0]?.perfil !== 'empleado') throw new ErrorNucleo('Esa persona no está en el equipo.');
    const datos = {titulo, puntos, dias, detalle: n.detalle?.trim() || null, areaId: area.id, usuarioId: n.usuarioId || null, evidencia: n.evidencia, critica: n.critica ?? false, desde: n.desde, hasta: n.hasta};
    const [r] = n.id
      ? await tx.db.update(rutinas).set(datos).where(and(eq(rutinas.empresaId, tx.empresaId), eq(rutinas.id, n.id))).returning({id: rutinas.id})
      : await tx.db.insert(rutinas).values({...datos, empresaId: tx.empresaId, creadoPor: idActor(tx), creadoEn: tx.ahora}).returning({id: rutinas.id});
    if (!r) throw new ErrorNucleo('Esa rutina no existe.');
    await registrar(tx, {accion: n.id ? 'rutina_cambiada' : 'rutina_creada', detalle: {titulo, area: area.nombre}});
    return r.id;
  });
}

export async function pausarRutina(ctx: Ctx, id: string, activa: boolean): Promise<void> {
  exigirPerfil(ctx, 'gerencia', 'dueno');
  await enTransaccion(ctx, async (tx) => {
    const [r] = await tx.db.update(rutinas).set({activa}).where(and(eq(rutinas.empresaId, tx.empresaId), eq(rutinas.id, id))).returning();
    if (!r) throw new ErrorNucleo('Esa rutina no existe.');
    await registrar(tx, {accion: activa ? 'rutina_reanudada' : 'rutina_pausada', detalle: {titulo: r.titulo}});
  });
}

/** Crea las órdenes de las rutinas a las que ya les llegó la hora. Si el programa estuvo apagado toda la franja, ese día no se reclama. */
export async function ponerRutinas(tx: Ctx): Promise<void> {
  const {zonaHoraria: zona} = await empresaDe(tx);
  const hoy = fechaLocal(tx.ahora, zona);
  const hora = horaLocal(tx.ahora, zona);
  // Una rutina que cruza la medianoche puede seguir siendo la de ayer.
  const suyas = await tx.db.select().from(rutinas).where(and(eq(rutinas.empresaId, tx.empresaId), eq(rutinas.activa, true)));
  const quien = suyas.length ? await directorio(tx) : null;
  for (const r of suyas) {
    const cruza = r.hasta < r.desde;
    const dia = cruza && hora < r.hasta ? sumarDias(hoy, -1) : hoy;
    if (!r.dias.includes(diaSemana(dia)) || (r.ultimoDia ?? '') >= dia) continue;
    const desde = aUtc(dia, r.desde, zona)!;
    const hasta = aUtc(cruza ? sumarDias(dia, 1) : dia, r.hasta, zona)!;
    if (tx.ahora < desde || tx.ahora >= hasta || r.creadoEn >= hasta) continue;
    await tx.db.update(rutinas).set({ultimoDia: dia}).where(eq(rutinas.id, r.id));
    const origen = `rutina:${r.id}`;
    const [ayer] = await tx.db.select({id: operaciones.id}).from(operaciones).where(and(eq(operaciones.empresaId, tx.empresaId), eq(operaciones.origen, origen), eq(operaciones.estado, 'confirmada')));
    // La de ayer sigue abierta: reclamar dos veces lo mismo no ayuda a nadie.
    if (ayer) continue;
    const sigue = r.usuarioId ? quien!.una(r.usuarioId)[0] : null;
    await crearEncargo(tx, {...r, usuarioId: sigue?.perfil === 'empleado' ? sigue.id : null, activaEn: desde, venceEn: hasta, origen}, r.creadoPor, 'Rutina');
  }
}

// ---------- lecturas ----------

export async function rutinasDe(ctx: Ctx) {
  return ctx.db.select({r: rutinas, area: areas.nombre, areaClave: areas.clave, persona: usuarios.nombre}).from(rutinas).innerJoin(areas, eq(areas.id, rutinas.areaId)).leftJoin(usuarios, eq(usuarios.id, rutinas.usuarioId))
    .where(eq(rutinas.empresaId, ctx.empresaId)).orderBy(desc(rutinas.activa), asc(rutinas.desde), asc(rutinas.titulo));
}

/** Las órdenes ya terminadas o retiradas, la última primero. */
export function encargosCerrados(ctx: Ctx, cuantos = 200) {
  return ctx.db.select({
    id: operaciones.id, titulo: operaciones.titulo, pide: operaciones.cliente, estado: operaciones.estado, areaClave: areas.clave, area: areas.nombre,
    quien: usuarios.nombre, cerradaEn: tareas.cerradaEn, venceEn: tareas.venceEn, creadoEn: operaciones.creadoEn,
  }).from(operaciones).innerJoin(tareas, eq(tareas.operacionId, operaciones.id)).innerJoin(areas, eq(areas.id, tareas.areaId)).leftJoin(usuarios, eq(usuarios.id, tareas.cerradaPor))
    .where(and(eq(operaciones.empresaId, ctx.empresaId), eq(operaciones.clase, ENCARGO), ne(operaciones.estado, 'confirmada')))
    .orderBy(desc(sql`coalesce(${tareas.cerradaEn}, ${operaciones.creadoEn})`)).limit(cuantos);
}

/** Lo que alguien del equipo pidió a otras áreas y sigue abierto. */
export async function misPedidos(ctx: Ctx) {
  return ctx.db.select({id: operaciones.id, titulo: operaciones.titulo, area: areas.nombre, areaClave: areas.clave, venceEn: tareas.venceEn, estado: tareas.estado, quien: usuarios.nombre, confirmada: sql<boolean>`${tareas.tomadaEn} is not null`})
    .from(operaciones).innerJoin(tareas, eq(tareas.operacionId, operaciones.id)).innerJoin(areas, eq(areas.id, tareas.areaId)).leftJoin(usuarios, eq(usuarios.id, tareas.tomadaPor))
    .where(and(eq(operaciones.empresaId, ctx.empresaId), eq(operaciones.clase, ENCARGO), eq(operaciones.creadoPor, idActor(ctx)), eq(operaciones.estado, 'confirmada'))).orderBy(asc(tareas.venceEn));
}

/** Quién cubre cada área, para cuando hay que decidir sin preguntar: en turno y con menos cosas entre manos. */
export async function quienPuede(tx: Ctx, areaId: string): Promise<string | null> {
  const quien = await directorio(tx);
  const dentro = quien.area(areaId).filter((p) => p.enTurno && p.perfil === 'empleado');
  if (!dentro.length) return null;
  const carga = await tx.db.select({id: tareas.tomadaPor, n: sql<number>`count(*)::int`}).from(tareas)
    .where(and(eq(tareas.empresaId, tx.empresaId), inArray(tareas.tomadaPor, dentro.map((p) => p.id)), inArray(tareas.estado, ['pendiente', 'en_proceso', 'reconfirmar', 'bloqueada']))).groupBy(tareas.tomadaPor);
  const de = (id: string) => carga.find((c) => c.id === id)?.n ?? 0;
  // Antes quien es de esa área nada más: a quien cubre varias se le necesita en las otras.
  const cubre = await tx.db.select({id: usuarioAreas.usuarioId, n: sql<number>`count(*)::int`}).from(usuarioAreas).where(inArray(usuarioAreas.usuarioId, dentro.map((p) => p.id))).groupBy(usuarioAreas.usuarioId);
  const varias = (id: string) => cubre.find((c) => c.id === id)?.n ?? 1;
  return [...dentro].sort((a, b) => de(a.id) - de(b.id) || varias(a.id) - varias(b.id) || a.nombre.localeCompare(b.nombre))[0].id;
}
