import {NextResponse} from 'next/server';

// Quién puede mostrar la Torre dentro de su página: ella misma y, si está conectada, la app central.
export function middleware() {
  const res = NextResponse.next();
  const central = String(process.env.CENTRAL_URL || '').replace(/\/+$/, '');
  if (central) res.headers.set('Content-Security-Policy', `frame-ancestors 'self' ${central}`);
  else res.headers.set('X-Frame-Options', 'SAMEORIGIN');
  return res;
}

export const config = {runtime: 'nodejs', matcher: ['/((?!_next/static|_next/image|.*\\.(?:png|svg|ico|js|webmanifest)$).*)']};
