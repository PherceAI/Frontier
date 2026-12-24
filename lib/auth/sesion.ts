import {createHmac, randomBytes} from 'node:crypto';
import {iguales} from './clave.ts';

// Sesión firmada (HMAC) en una cookie HttpOnly. El perfil no va aquí: se consulta en cada petición,
// así una baja o un cambio de PIN aplica en el siguiente toque.

export interface Token {
  uid: string;
  /** Versión de sesión del usuario: si cambia en la base, este token deja de valer. */
  v: number;
  iat: number;
}

const global = globalThis as unknown as {__torreSecreto?: string};
function secreto(): string {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  if (process.env.NODE_ENV === 'production') throw new Error('Falta SESSION_SECRET en producción');
  return (global.__torreSecreto ??= randomBytes(32).toString('hex'));
}

const firmar = (cuerpo: string) => createHmac('sha256', secreto()).update(cuerpo).digest('base64url');

export function firmarToken(u: {id: string; sesionVersion: number}, ahora: Date): string {
  const t: Token = {uid: u.id, v: u.sesionVersion, iat: ahora.getTime()};
  const cuerpo = Buffer.from(JSON.stringify(t)).toString('base64url');
  return `${cuerpo}.${firmar(cuerpo)}`;
}

/** Quien llegó de la app central con un pase válido y todavía debe escribir su clave. Dura diez minutos y no da acceso a nada. */
export interface Espera {quien: string; ir: string; vence: number}
const selloEspera = (cuerpo: string) => firmar(`espera\n${cuerpo}`);
export const ESPERA_MS = 10 * 60_000;

export function firmarEspera(quien: string, ir: string, ahora: Date): string {
  const cuerpo = Buffer.from(JSON.stringify({quien, ir, vence: ahora.getTime() + ESPERA_MS} satisfies Espera)).toString('base64url');
  return `${cuerpo}.${selloEspera(cuerpo)}`;
}

export function leerEspera(texto: string | undefined, ahora: Date): Espera | null {
  const [cuerpo, firma] = (texto ?? '').split('.');
  if (!cuerpo || !firma || !iguales(firma, selloEspera(cuerpo))) return null;
  const e = JSON.parse(Buffer.from(cuerpo, 'base64url').toString('utf8')) as Espera;
  return e.vence > ahora.getTime() ? e : null;
}

export function leerToken(token: string | undefined): Token | null {
  const [cuerpo, firma] = (token ?? '').split('.');
  if (!cuerpo || !firma || !iguales(firma, firmar(cuerpo))) return null;
  try {
    return JSON.parse(Buffer.from(cuerpo, 'base64url').toString('utf8')) as Token;
  } catch {
    return null;
  }
}
