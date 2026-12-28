import {and, asc, eq, inArray, ne, or} from 'drizzle-orm';
import {operacionVersiones, recursos, reservas, tareas, usuarioAreas, usuarios} from '../lib/db/schema.ts';
import {ErrorNucleo, idActor, operacionDe, type Ctx} from './ctx.ts';
import {esEncargo} from './reglas.ts';

// La orden de pedido: la hoja que se pega en la cocina y se manda al grupo. Sale sola de lo que se cotizó.
// La lee todo el equipo, así que aquí no entra ni un precio: se copia campo por campo, nunca el expediente entero.

export interface OrdenPedido {
  id: string;
  numero: number;
  version: number;
  titulo: string;
  cliente: string;
  inicio: Date;
  fin: Date;
  cantidad: number;
  ninos: number;
  recursos: string[];
  montaje: string | null;
  detalles: {nombre: string; valor: string}[];
  notas: string | null;
  items: {descripcion: string; cantidad: number; categoria: string | null; incluye: string[]; hora: string | null; veces?: {n: number; de: string}}[];
  responde: string | null;
  confirmada: boolean;
  cancelada: boolean;
}

export async function ordenDe(ctx: Ctx, id: string): Promise<OrdenPedido> {
  const op = await operacionDe(ctx, id);
  if (esEncargo(op)) throw new ErrorNucleo('Ese expediente no existe.');
  if (ctx.actor.perfil === 'empleado') {
    // Quien tiene algo que hacer en ese evento, por su área o porque se lo encargaron.
    const mias = await ctx.db.select({id: usuarioAreas.areaId}).from(usuarioAreas).where(eq(usuarioAreas.usuarioId, idActor(ctx)));
    const [toca] = await ctx.db.select({id: tareas.id}).from(tareas).where(and(
      eq(tareas.operacionId, id), ne(tareas.estado, 'cancelada'), or(eq(tareas.tomadaPor, idActor(ctx)), mias.length ? inArray(tareas.areaId, mias.map((a) => a.id)) : undefined),
    )).limit(1);
    if (!toca) throw new ErrorNucleo('Ese evento no está a tu cargo.');
  }
  const [[{datos}], lugares, [responde]] = await Promise.all([
    ctx.db.select({datos: operacionVersiones.datos}).from(operacionVersiones).where(and(eq(operacionVersiones.operacionId, id), eq(operacionVersiones.version, op.versionActual))),
    ctx.db.select({nombre: recursos.nombre}).from(reservas).innerJoin(recursos, eq(recursos.id, reservas.recursoId)).where(eq(reservas.operacionId, id)).orderBy(asc(recursos.orden)),
    ctx.db.select({nombre: usuarios.nombre}).from(usuarios).where(eq(usuarios.id, op.responsableId ?? op.creadoPor)),
  ]);
  return {
    id, numero: op.numero, version: op.versionActual, titulo: op.titulo, cliente: op.cliente, inicio: op.inicio, fin: op.fin, cantidad: op.cantidad, ninos: datos.ninos ?? 0,
    recursos: lugares.map((r) => r.nombre), montaje: datos.montaje, detalles: datos.detalles ?? [], notas: datos.notas,
    items: datos.items.map((i) => ({descripcion: i.descripcion, cantidad: i.cantidad, categoria: i.categoria, incluye: i.incluye ?? [], hora: i.hora ?? null, ...(i.veces && {veces: i.veces})})),
    responde: responde?.nombre ?? null, confirmada: !['tentativa', 'expirada', 'cancelada'].includes(op.estado), cancelada: op.estado === 'cancelada',
  };
}
