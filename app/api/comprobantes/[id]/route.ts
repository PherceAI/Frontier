import {and, eq} from 'drizzle-orm';
import {usuarioActual} from '@/lib/auth/cookies.ts';
import {getDb} from '@/lib/db/index.ts';
import {pagos} from '@/lib/db/schema.ts';
import {leerFoto} from '@/lib/fotos.ts';

/** La foto de un comprobante. Dice cuánto se pagó, así que solo la ve quien ve el dinero. */
export async function GET(_: Request, {params}: {params: Promise<{id: string}>}) {
  const {id} = await params;
  const u = await usuarioActual();
  if (!u) return new Response(null, {status: 401});
  if (u.perfil === 'empleado') return new Response(null, {status: 403});
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response(null, {status: 404});
  const [p] = await (await getDb()).select().from(pagos).where(and(eq(pagos.empresaId, u.empresaId), eq(pagos.id, id)));
  const b = p?.comprobante && (await leerFoto(p.empresaId, p.comprobante).catch(() => null));
  if (!b) return new Response(null, {status: 404});
  return new Response(new Uint8Array(b), {headers: {'Content-Type': p.comprobanteTipo ?? 'image/jpeg', 'Cache-Control': 'private, no-store'}});
}
