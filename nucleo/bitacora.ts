import {createHash} from 'node:crypto';
import {asc, desc, eq} from 'drizzle-orm';
import {bitacora} from '../lib/db/schema.ts';
import type {Ctx} from './ctx.ts';

type Fila = Omit<typeof bitacora.$inferSelect, 'id' | 'huella'>;

/** JSON con las claves ordenadas: Postgres no conserva el orden de un jsonb. */
function canonico(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonico).join(',')}]`;
  if (v && typeof v === 'object') {
    return `{${Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => `${JSON.stringify(k)}:${canonico(x)}`).join(',')}}`;
  }
  return JSON.stringify(v ?? null);
}

const huellaDe = (f: Fila) =>
  createHash('sha256')
    .update(canonico([f.huellaAnterior, f.empresaId, f.operacionId, f.tareaId, f.actorId, f.actorNombre, f.accion, f.detalle, f.en.toISOString()]))
    .digest('hex');

export interface Apunte {
  accion: string;
  operacionId?: string;
  tareaId?: string;
  detalle?: Record<string, unknown>;
}

/** Deja rastro. Se llama dentro de la misma transacción que el cambio. */
export async function registrar(tx: Ctx, a: Apunte) {
  const [ultima] = await tx.db.select({huella: bitacora.huella}).from(bitacora)
    .where(eq(bitacora.empresaId, tx.empresaId)).orderBy(desc(bitacora.id)).limit(1);
  const fila: Fila = {
    empresaId: tx.empresaId,
    operacionId: a.operacionId ?? null,
    tareaId: a.tareaId ?? null,
    actorId: tx.actor.id,
    actorNombre: tx.actor.nombre,
    accion: a.accion,
    // Pasa por JSON para guardar y firmar exactamente lo mismo (sin undefined ni fechas sueltas).
    detalle: JSON.parse(JSON.stringify(a.detalle ?? {})),
    en: tx.ahora,
    huellaAnterior: ultima?.huella ?? '',
  };
  await tx.db.insert(bitacora).values({...fila, huella: huellaDe(fila)});
}

/** Recorre la cadena. Si alguien alteró o quitó una fila intermedia, dice desde cuál no cuadra. */
export async function verificarBitacora(ctx: Ctx): Promise<{ok: true; filas: number} | {ok: false; desdeId: number}> {
  const filas = await ctx.db.select().from(bitacora).where(eq(bitacora.empresaId, ctx.empresaId)).orderBy(asc(bitacora.id));
  let anterior = '';
  for (const f of filas) {
    if (f.huellaAnterior !== anterior || f.huella !== huellaDe(f)) return {ok: false, desdeId: f.id};
    anterior = f.huella;
  }
  return {ok: true, filas: filas.length};
}
