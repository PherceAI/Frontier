import {NextResponse} from 'next/server';
import {usuarioActual} from '@/lib/auth/cookies.ts';
import {getDb} from '@/lib/db/index.ts';
import {marca} from '@/nucleo/parte.ts';

export const dynamic = 'force-dynamic';

/** ¿Pasó algo desde la última vez? La pantalla lo pregunta cada pocos segundos y solo se actualiza si cambió. */
export async function GET() {
  const u = await usuarioActual();
  if (!u) return NextResponse.json({fuera: true}, {status: 401, headers: {'Cache-Control': 'no-store'}});
  return NextResponse.json({marca: await marca({db: await getDb(), empresaId: u.empresaId, actor: {id: u.id, nombre: u.nombre, perfil: u.perfil}, ahora: new Date()})}, {headers: {'Cache-Control': 'no-store'}});
}
