import {llaves} from '@/lib/push.ts';

export const dynamic = 'force-dynamic';

/** La llave pública que necesita el navegador para activar los avisos. */
export async function GET() {
  return Response.json({llave: (await llaves()).publicKey});
}
