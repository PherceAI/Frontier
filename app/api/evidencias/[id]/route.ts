import {and, eq} from 'drizzle-orm';
import {usuarioActual} from '@/lib/auth/cookies.ts';
import {getDb} from '@/lib/db/index.ts';
import {evidencias} from '@/lib/db/schema.ts';
import {leerFoto} from '@/lib/fotos.ts';

/** La foto de una evidencia, solo para gente de la misma empresa. */
export async function GET(_: Request, {params}: {params: Promise<{id: string}>}) {
  const {id} = await params;
  const u = await usuarioActual();
  if (!u) return new Response(null, {status: 401});
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response(null, {status: 404});
  const [e] = await (await getDb()).select().from(evidencias).where(and(eq(evidencias.empresaId, u.empresaId), eq(evidencias.id, id)));
  const b = e && (await leerFoto(e.empresaId, e.archivo).catch(() => null));
  if (!b) return new Response(null, {status: 404});
  return new Response(new Uint8Array(b), {headers: {'Content-Type': e.tipo, 'Cache-Control': 'private, max-age=86400'}});
}
