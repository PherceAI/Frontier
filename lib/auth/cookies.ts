import {cache} from 'react';
import {cookies} from 'next/headers';
import {redirect} from 'next/navigation';
import {getDb} from '../db/index.ts';
import type {Perfil} from '../db/schema.ts';
import {DURACION_MS, usuarioDeSesion, type Usuario} from '../../nucleo/personal.ts';
import {empresaDe, type Ctx} from '../../nucleo/ctx.ts';
import {parte} from '../../nucleo/parte.ts';
import {ESPERA_MS, firmarEspera, firmarToken, leerEspera, leerToken} from './sesion.ts';

const COOKIE = 'torre_sesion';
const ESPERA = 'torre_espera';
const opciones = {httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/'} as const;
export const INICIO_DE: Record<Perfil, string> = {dueno: '/torre', gerencia: '/torre', empleado: '/turno'};

export async function iniciarSesion(u: Usuario) {
  const c = await cookies();
  c.set(COOKIE, firmarToken(u, new Date()), {...opciones, maxAge: DURACION_MS[u.perfil] / 1000});
  c.delete(ESPERA);
}

/** Ya se sabe quién es, por su pase; falta su clave. */
export async function esperarClave(u: Usuario, ir: string) {
  const c = await cookies();
  c.delete(COOKIE);
  c.set(ESPERA, firmarEspera(u.id, ir, new Date()), {...opciones, maxAge: ESPERA_MS / 1000});
}
export const quienEspera = async () => leerEspera((await cookies()).get(ESPERA)?.value, new Date());

export async function cerrarSesion() {
  const c = await cookies();
  c.delete(COOKIE);
  c.delete(ESPERA);
}

/** Una sola lectura por petición, aunque la pidan el marco y la página. */
export const usuarioActual = cache(async (): Promise<Usuario | null> =>
  usuarioDeSesion(await getDb(), leerToken((await cookies()).get(COOKIE)?.value), new Date()));

/** El contexto de quien está conectado. Si no hay sesión o el perfil no corresponde, lo lleva a donde sí. */
export async function requerir(...perfiles: Perfil[]): Promise<Ctx> {
  const u = await usuarioActual();
  if (!u) redirect('/entrar');
  if (!perfiles.includes(u.perfil)) redirect(INICIO_DE[u.perfil]);
  return {db: await getDb(), empresaId: u.empresaId, actor: {id: u.id, nombre: u.nombre, perfil: u.perfil}, ahora: new Date()};
}

export const empresaActual = cache(async () => {
  const u = await usuarioActual();
  if (!u) redirect('/entrar');
  return empresaDe({db: await getDb(), empresaId: u.empresaId, actor: u, ahora: new Date()});
});

/** Lo que Torre sabe en este momento. Una sola vez por petición: lo usan la sala y quien acompaña en las demás pantallas. */
export const parteActual = cache(async () => parte(await requerir('gerencia', 'dueno')));
