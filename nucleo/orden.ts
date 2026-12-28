import {and, asc, eq} from 'drizzle-orm';
import {operacionVersiones, recursos, reservas, usuarios} from '../lib/db/schema.ts';
import {ErrorNucleo, operacionDe, type Ctx} from './ctx.ts';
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
  // La lee cualquiera del equipo: quien no tiene nada que hacer ahí también pregunta qué hay. Lo que venció sin confirmar ya no es un evento.
  if (ctx.actor.perfil === 'empleado' && op.estado === 'expirada') throw new ErrorNucleo('Ese evento ya no va.');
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
