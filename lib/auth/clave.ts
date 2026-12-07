import {createHash, randomBytes, randomInt, scrypt as scryptCb, timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';

// scrypt asíncrono: corre en el pool de hilos de Node y no congela el servidor mientras calcula.
const scrypt = promisify(scryptCb) as (clave: string, sal: string, largo: number) => Promise<Buffer>;

export function iguales(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

/** scrypt con sal propia: «sal:hash». */
export async function hashClave(clave: string): Promise<string> {
  const sal = randomBytes(16).toString('hex');
  return `${sal}:${(await scrypt(clave, sal, 64)).toString('hex')}`;
}

/** Sin hash guardado calcula igual, para que el tiempo de respuesta no delate si la cuenta existe. */
export async function verificarClave(clave: string, guardada: string | null | undefined): Promise<boolean> {
  const [sal, hash] = (guardada ?? 'nadie:').split(':');
  const calculado = (await scrypt(clave, sal, 64)).toString('hex');
  return Boolean(hash) && iguales(calculado, hash);
}

/** PIN al azar, sin los que cualquiera prueba primero (1111, 1234, 4321…). */
export function pinNuevo(): string {
  for (;;) {
    const pin = String(randomInt(10_000)).padStart(4, '0');
    const pasos = [1, 2, 3].map((i) => Number(pin[i]) - Number(pin[i - 1]));
    if (!pasos.every((p) => p === pasos[0] && Math.abs(p) <= 1)) return pin;
  }
}

export const tokenNuevo = () => randomBytes(24).toString('base64url');
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

// Freno por dirección IP, en memoria: 30 fallos en 15 minutos. Complementa el bloqueo por cuenta, que vive en la base.
const fallidos = new Map<string, {n: number; desde: number}>();
const VENTANA = 15 * 60_000;

export function ipFrenada(ip: string, ahora = Date.now()): boolean {
  const f = fallidos.get(ip);
  return Boolean(f && ahora - f.desde <= VENTANA && f.n >= 30);
}

export function falloDeIp(ip: string, ahora = Date.now()) {
  if (fallidos.size > 5000) for (const [k, f] of fallidos) if (ahora - f.desde > VENTANA) fallidos.delete(k);
  const f = fallidos.get(ip);
  if (!f || ahora - f.desde > VENTANA) fallidos.set(ip, {n: 1, desde: ahora});
  else f.n += 1;
}
