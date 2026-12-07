import {and, eq, sql} from 'drizzle-orm';
import type {Db} from '../lib/db/index.ts';
import {empresas, operaciones, type Perfil} from '../lib/db/schema.ts';

export interface Actor {
  id: string | null;
  nombre: string;
  perfil: Perfil;
}

/** Quién hace qué, en qué empresa y a qué hora. Ninguna función del núcleo corre sin esto. */
export interface Ctx {
  db: Db;
  empresaId: string;
  actor: Actor;
  ahora: Date;
}

/** Un error que la persona puede entender y resolver. Su mensaje se muestra tal cual. */
export class ErrorNucleo extends Error {}

/**
 * Todo cambio corre en una transacción que toma turno por empresa: así la cadena de la bitácora
 * no se parte y dos personas nunca deciden sobre el mismo dato a la vez.
 */
export function enTransaccion<T>(ctx: Ctx, fn: (tx: Ctx) => Promise<T>): Promise<T> {
  return ctx.db.transaction(async (t) => {
    const db = t as unknown as Db;
    await db.execute(sql`select pg_advisory_xact_lock(hashtextextended(${ctx.empresaId}, 0))`);
    return fn({...ctx, db});
  });
}

/** La Torre cuando actúa sola: libera reservas, avisa y escala. */
export const comoTorre = (ctx: Ctx): Ctx => ({...ctx, actor: {id: null, nombre: 'Torre', perfil: 'gerencia'}});

export function exigirPerfil(ctx: Ctx, ...perfiles: Perfil[]) {
  if (!perfiles.includes(ctx.actor.perfil)) throw new ErrorNucleo('No tienes permiso para hacer esto.');
}

/** El id de quien actúa, para columnas obligatorias. Los procesos automáticos no llegan aquí. */
export function idActor(ctx: Ctx): string {
  if (!ctx.actor.id) throw new Error('Esta acción necesita una persona');
  return ctx.actor.id;
}

export async function empresaDe(ctx: Ctx) {
  const [e] = await ctx.db.select().from(empresas).where(eq(empresas.id, ctx.empresaId));
  if (!e) throw new ErrorNucleo('La empresa no existe.');
  return e;
}

export type Operacion = typeof operaciones.$inferSelect;

export async function operacionDe(ctx: Ctx, id: string): Promise<Operacion> {
  const [o] = await ctx.db.select().from(operaciones).where(and(eq(operaciones.empresaId, ctx.empresaId), eq(operaciones.id, id)));
  if (!o) throw new ErrorNucleo('Ese expediente no existe.');
  return o;
}
