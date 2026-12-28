import {eq} from 'drizzle-orm';
import type {Ctx} from '../../nucleo/ctx.ts';
import {getDb} from '../db/index.ts';
import {operaciones} from '../db/schema.ts';
import {iguales} from './clave.ts';
import {firmar} from './sesion.ts';

// El enlace que se le manda al cliente. Va firmado, así que no se puede adivinar ni cambiar para ver otra cotización.
// Siempre es el mismo para el mismo evento: si la cotización cambia, el cliente abre el de siempre y ve la nueva.

const sello = (id: string) => firmar(`cliente:${id}`).slice(0, 22);

export const rutaDeCliente = (operacionId: string) => `/c/${Buffer.from(operacionId.replaceAll('-', ''), 'hex').toString('base64url')}${sello(operacionId)}`;

export function operacionDelEnlace(token: string): string | null {
  if (!/^[\w-]{44}$/.test(token)) return null;
  const hex = Buffer.from(token.slice(0, 22), 'base64url').toString('hex');
  const id = [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
  return iguales(token.slice(22), sello(id)) ? id : null;
}

/** Quien abre el enlace actúa como el cliente de esa cotización y nada más. */
export async function ctxDeCliente(token: string): Promise<{id: string; ctx: Ctx} | null> {
  const id = operacionDelEnlace(token);
  if (!id) return null;
  const db = await getDb();
  const [op] = await db.select({empresaId: operaciones.empresaId, cliente: operaciones.cliente}).from(operaciones).where(eq(operaciones.id, id));
  return op ? {id, ctx: {db, empresaId: op.empresaId, actor: {id: null, nombre: op.cliente, perfil: 'empleado'}, ahora: new Date()}} : null;
}
