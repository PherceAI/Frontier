import {and, asc, eq, gt, inArray, lt, lte, ne, or, sql} from 'drizzle-orm';
import {excepciones, operaciones, operacionVersiones, recursos, reservas, tareas, type DatosVersion} from '../lib/db/schema.ts';
import {enumerar} from '../lib/cambios.ts';
import {avisar, directorio} from './avisos.ts';
import {registrar} from './bitacora.ts';
import {comoTorre, empresaDe, enTransaccion, ErrorNucleo, exigirPerfil, idActor, operacionDe, type Ctx, type Operacion} from './ctx.ts';
import {exigirCuadre} from './cotizacion.ts';
import {clasesDe, PRINCIPAL} from './reglas.ts';

export interface NuevaOperacion {
  clase?: string;
  titulo: string;
  cliente: string;
  contacto: string | null;
  inicio: Date;
  fin: Date;
  cantidad: number;
  ninos?: number;
  totalCentavos: number;
  ajusteCentavos?: number;
  recursoIds: string[];
  montaje: string | null;
  detalles?: DatosVersion['detalles'];
  notas: string | null;
  items: DatosVersion['items'];
}

const MIN = 60_000;
const HORA = 60 * MIN;

/** Lo que ocupa el calendario entre dos horas. Las tentativas vencidas ya no cuentan. */
export function ocupacion(ctx: Ctx, desde: Date, hasta: Date, excepto?: string) {
  return ctx.db
    .select({
      operacionId: operaciones.id, titulo: operaciones.titulo, estado: operaciones.estado, inicio: operaciones.inicio, fin: operaciones.fin,
      recursoId: recursos.id, recurso: recursos.nombre, desde: reservas.desde, hasta: reservas.hasta,
    })
    .from(reservas)
    .innerJoin(operaciones, eq(operaciones.id, reservas.operacionId))
    .innerJoin(recursos, eq(recursos.id, reservas.recursoId))
    .where(and(
      eq(reservas.empresaId, ctx.empresaId), eq(reservas.activa, true), lt(reservas.desde, hasta), gt(reservas.hasta, desde),
      or(ne(operaciones.estado, 'tentativa'), gt(operaciones.expiraEn, ctx.ahora)),
      excepto ? ne(operaciones.id, excepto) : undefined,
    ))
    .orderBy(asc(reservas.desde));
}

export async function exigirLibre(tx: Ctx, recursoIds: string[], desde: Date, hasta: Date, excepto?: string) {
  const choque = (await ocupacion(tx, desde, hasta, excepto)).find((o) => recursoIds.includes(o.recursoId));
  if (choque) throw new ErrorNucleo(`${choque.recurso} ya está ocupado a esa hora por «${choque.titulo}», contando preparación y retiro.`);
}

/** Suelta los recursos de las tentativas que nadie confirmó a tiempo. */
export async function liberarVencidas(tx: Ctx) {
  const vencidas = await tx.db.update(operaciones).set({estado: 'expirada'})
    .where(and(eq(operaciones.empresaId, tx.empresaId), eq(operaciones.estado, 'tentativa'), lte(operaciones.expiraEn, tx.ahora)))
    .returning({id: operaciones.id});
  if (!vencidas.length) return;
  await tx.db.update(reservas).set({activa: false}).where(inArray(reservas.operacionId, vencidas.map((v) => v.id)));
  for (const v of vencidas) await registrar(comoTorre(tx), {accion: 'reserva_expirada', operacionId: v.id});
}

const vencimiento = (ahora: Date, horas: number, inicio: Date) => new Date(Math.min(ahora.getTime() + horas * HORA, inicio.getTime()));

/** Una tentativa vencida puede volver si el recurso sigue libre. */
export async function reabrir(tx: Ctx, op: Operacion): Promise<Operacion> {
  if (op.estado !== 'expirada') return op;
  if (op.inicio <= tx.ahora) throw new ErrorNucleo('La reserva venció y la fecha ya pasó.');
  const suyas = await tx.db.select().from(reservas).where(eq(reservas.operacionId, op.id));
  if (suyas.length) await exigirLibre(tx, suyas.map((r) => r.recursoId), suyas[0].desde, suyas[0].hasta, op.id);
  const {politicas} = await empresaDe(tx);
  await tx.db.update(reservas).set({activa: true}).where(eq(reservas.operacionId, op.id));
  const [abierta] = await tx.db.update(operaciones)
    .set({estado: 'tentativa', expiraEn: vencimiento(tx.ahora, politicas.tentativaHoras, op.inicio)})
    .where(eq(operaciones.id, op.id)).returning();
  await registrar(tx, {accion: 'reserva_reabierta', operacionId: op.id});
  return abierta;
}

/** Lo que debe cumplir una operación, al crearla y al cambiarla. Devuelve lo elegido y el tramo que ocupa. */
export async function validar(tx: Ctx, n: NuevaOperacion, {politicas, vocabulario}: Awaited<ReturnType<typeof empresaDe>>) {
  const clase = clasesDe(vocabulario).find((c) => c.clave === (n.clase ?? PRINCIPAL));
  if (!clase) throw new ErrorNucleo('Ese tipo de reserva no existe.');
  const ids = [...new Set(n.recursoIds)];
  if (!n.titulo.trim() || !n.cliente.trim()) throw new ErrorNucleo('Escribe el nombre y el cliente.');
  if (!ids.length && !clase.sinRecurso) throw new ErrorNucleo('Elige al menos un espacio o recurso.');
  if (!Number.isInteger(n.cantidad) || n.cantidad < 1) throw new ErrorNucleo('La cantidad debe ser un número mayor a cero.');
  if (n.ninos !== undefined && (!Number.isInteger(n.ninos) || n.ninos < 0 || n.ninos > n.cantidad)) throw new ErrorNucleo('Revisa cuántos son niños.');
  exigirCuadre(n);
  if (n.inicio <= tx.ahora) throw new ErrorNucleo('Esa fecha ya pasó.');
  if (n.fin <= n.inicio) throw new ErrorNucleo('Tiene que terminar después de empezar.');
  const elegidos = !ids.length ? [] : await tx.db.select().from(recursos)
    .where(and(eq(recursos.empresaId, tx.empresaId), eq(recursos.activo, true), inArray(recursos.id, ids))).orderBy(recursos.orden);
  if (elegidos.length !== ids.length) throw new ErrorNucleo('Uno de los espacios elegidos no existe.');
  const cupo = elegidos.length ? elegidos.reduce((s, r) => s + (r.capacidad ?? Infinity), 0) : Infinity;
  if (n.cantidad > cupo) throw new ErrorNucleo(`${elegidos.map((r) => r.nombre).join(' y ')} admite hasta ${cupo}.`);
  return {elegidos, desde: new Date(n.inicio.getTime() - politicas.preparacionMin * MIN), hasta: new Date(n.fin.getTime() + politicas.retiroMin * MIN)};
}

export const datosDe = ({recursoIds, inicio, fin, ...n}: NuevaOperacion, elegidos: {nombre: string}[]): DatosVersion =>
  ({...n, inicio: inicio.toISOString(), fin: fin.toISOString(), recursos: elegidos.map((r) => r.nombre)});

/** Última barrera: si algo se coló entre la revisión y el guardado, la base lo rechaza (23P01). */
export async function sinChoques<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    const codigo = (e as {code?: string}).code ?? (e as {cause?: {code?: string}}).cause?.code;
    if (codigo === '23P01') throw new ErrorNucleo('Alguien acaba de reservar ese espacio a la misma hora.');
    throw e;
  }
}

/** Reserva tentativa: ocupa el calendario por un tiempo y guarda la versión 1 del expediente. */
export async function reservar(ctx: Ctx, n: NuevaOperacion): Promise<{id: string; numero: number}> {
  exigirPerfil(ctx, 'gerencia', 'dueno');
  return sinChoques(() => enTransaccion(ctx, async (tx) => {
    await liberarVencidas(tx);
    const empresa = await empresaDe(tx);
    const {politicas} = empresa;
    const {elegidos, desde, hasta} = await validar(tx, n, empresa);
    await exigirLibre(tx, elegidos.map((r) => r.id), desde, hasta);

    const [{siguiente}] = await tx.db.select({siguiente: sql<number>`greatest(coalesce(max(${operaciones.numero}), 0), 0)::int + 1`})
      .from(operaciones).where(eq(operaciones.empresaId, tx.empresaId));
    const creadoPor = idActor(tx);
    const {titulo, cliente, contacto, inicio, fin, cantidad, totalCentavos} = n;
    const [op] = await tx.db.insert(operaciones).values({
      empresaId: tx.empresaId, numero: siguiente, clase: n.clase ?? PRINCIPAL, titulo, cliente, contacto, inicio, fin, cantidad, totalCentavos,
      estado: 'tentativa', expiraEn: vencimiento(tx.ahora, politicas.tentativaHoras, inicio), responsableId: creadoPor, creadoPor, creadoEn: tx.ahora,
    }).returning();
    if (elegidos.length) await tx.db.insert(reservas).values(elegidos.map((r) => ({empresaId: tx.empresaId, operacionId: op.id, recursoId: r.id, desde, hasta})));
    await tx.db.insert(operacionVersiones).values({
      empresaId: tx.empresaId, operacionId: op.id, version: 1, creadoPor, creadoEn: tx.ahora,
      datos: datosDe(n, elegidos),
    });
    await registrar(tx, {accion: 'reserva_creada', operacionId: op.id, detalle: {titulo, cantidad, clase: op.clase, recursos: elegidos.map((r) => r.nombre), expiraEn: op.expiraEn}});
    return {id: op.id, numero: op.numero};
  }));
}

export async function cancelar(ctx: Ctx, id: string, motivo: string): Promise<void> {
  exigirPerfil(ctx, 'gerencia', 'dueno');
  await enTransaccion(ctx, async (tx) => {
    const op = await operacionDe(tx, id);
    if (!motivo.trim()) throw new ErrorNucleo('Escribe el motivo de la cancelación.');
    if (op.estado === 'cancelada' || op.estado === 'cerrada') throw new ErrorNucleo('Este expediente ya está cerrado.');
    await tx.db.update(operaciones).set({estado: 'cancelada'}).where(eq(operaciones.id, id));
    await tx.db.update(reservas).set({activa: false}).where(eq(reservas.operacionId, id));
    const sueltas = await tx.db.update(tareas).set({estado: 'cancelada'}).where(and(eq(tareas.operacionId, id), ne(tareas.estado, 'verificada'))).returning();
    await descartarExcepcion(tx, id, 'El expediente se canceló');
    await registrar(tx, {accion: 'operacion_cancelada', operacionId: id, detalle: {motivo: motivo.trim()}});
    // Solo se avisa a quien ya lo tenía en su lista.
    const activas = sueltas.filter((t) => t.activaEn <= tx.ahora);
    const quien = await directorio(tx);
    for (const areaId of new Set(activas.map((t) => t.areaId))) {
      await avisar(tx, {
        clave: `cancelada:${id}:${areaId}`, nivel: 1, operacionId: id, titulo: `Se canceló «${op.titulo}»`,
        texto: `Ya no hace falta: ${enumerar(activas.filter((t) => t.areaId === areaId).map((t) => t.titulo))}.`, a: quien.area(areaId),
      });
    }
  });
}

/** Cierra la solicitud que quedó sin sentido, para que no siga en la bandeja del dueño. */
export async function descartarExcepcion(tx: Ctx, operacionId: string, nota: string) {
  await tx.db.update(excepciones).set({estado: 'rechazada', resueltaEn: tx.ahora, nota})
    .where(and(eq(excepciones.operacionId, operacionId), eq(excepciones.estado, 'pendiente')));
}
