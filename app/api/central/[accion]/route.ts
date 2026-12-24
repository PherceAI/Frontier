import {NextRequest, NextResponse} from 'next/server';
import {cerrarSesion, esperarClave, INICIO_DE, iniciarSesion, usuarioActual} from '@/lib/auth/cookies.ts';
import {conectada, leerElPase, llamadaValida, llavePublica, modoCentral, nombreCentral, urlCentral} from '@/lib/central.ts';
import {getDb} from '@/lib/db/index.ts';
import {ctxCentral, deLaPuerta, guardarDeCentral, personalParaCentral, type DeCentral} from '@/nucleo/central.ts';
import {empresaDe, ErrorNucleo} from '@/nucleo/ctx.ts';
import {areasDePuesto} from '@/rubros/index.ts';

export const dynamic = 'force-dynamic';

type Params = {params: Promise<{accion: string}>};
const json = (cuerpo: unknown, status = 200) => NextResponse.json(cuerpo, {status, headers: {'Cache-Control': 'no-store'}});
const nada = () => json({error: 'no existe'}, 404);
const sinRomper = (s: string) => s.replace(/[<>&"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** Página mínima para el marco de la app central: le dice qué pasó y ella sigue. */
const pagina = (mensaje: 'pase' | 'fuera', status: number) => new NextResponse(
  `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Torre de Control</title><body style="font:16px system-ui;padding:32px;color:#525252">Vuelve a abrir Torre desde ${sinRomper(nombreCentral)}.<script>parent!==window&&parent.postMessage(${JSON.stringify({zeus: mensaje})},${JSON.stringify(urlCentral)})</script></body></html>`,
  {status, headers: {'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store'}},
);
const ir = (ruta: string) => new NextResponse(null, {status: 303, headers: {Location: ruta, 'Cache-Control': 'no-store'}});
const firmada = (req: NextRequest, cuerpo: string) => llamadaValida(req.headers.get('x-zeus-firma'), req.method, req.nextUrl.pathname + req.nextUrl.search, cuerpo);

export async function GET(req: NextRequest, {params}: Params) {
  const {accion} = await params;
  if (accion === 'config') return json({url: urlCentral, modo: modoCentral, publica: llavePublica()});
  if (!conectada) return nada();

  if (accion === 'personal') {
    if (!(await firmada(req, ''))) return json({error: 'firma no válida'}, 401);
    return json({personal: await personalParaCentral(await ctxCentral(await getDb(), nombreCentral, new Date()))});
  }

  if (accion === 'entrar') {
    const pase = await leerElPase(req.nextUrl.searchParams.get('pase'));
    const u = pase && (await deLaPuerta(await getDb(), pase.id));
    if (!pase || !u) return pagina('pase', 401);
    const destino = pase.ir === '/' ? INICIO_DE[u.perfil] : pase.ir;
    // Si ya estaba dentro (con su clave, si manda), sigue igual.
    if ((await usuarioActual())?.id === u.id) return ir(destino);
    if (u.perfil !== 'empleado') {
      await esperarClave(u, destino);
      return ir('/entrar');
    }
    await iniciarSesion(u);
    return ir(destino);
  }

  if (accion === 'salir') {
    await cerrarSesion();
    return pagina('fuera', 200);
  }
  return nada();
}

export async function POST(req: NextRequest, {params}: Params) {
  if (!conectada || (await params).accion !== 'personal') return nada();
  const cuerpo = await req.text();
  if (!(await firmada(req, cuerpo))) return json({error: 'firma no válida'}, 401);
  try {
    const d = JSON.parse(cuerpo) as DeCentral & {puesto?: string | null};
    const ctx = await ctxCentral(await getDb(), nombreCentral, new Date());
    return json(await guardarDeCentral(ctx, d, areasDePuesto((await empresaDe(ctx)).rubro, d.puesto)));
  } catch (e) {
    if (e instanceof ErrorNucleo) return json({error: e.message}, 409);
    console.error('[central]', e);
    return json({error: 'Torre tuvo un error'}, 500);
  }
}
