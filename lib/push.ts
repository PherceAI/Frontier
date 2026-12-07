import {promises as fs} from 'node:fs';
import path from 'node:path';
import * as webpush from 'web-push';
import {carpetaDatos} from './db/index.ts';
import type {Enviar} from '../nucleo/avisos.ts';

// Notificaciones al teléfono (Web Push). El contenido viaja cifrado: ni Google ni Apple lo leen.

interface Llaves {publicKey: string; privateKey: string}
const global = globalThis as unknown as {__torreLlaves?: Promise<Llaves>};

/** Las llaves del servidor: las del entorno o unas propias, creadas una sola vez y guardadas junto a las fotos. */
export const llaves = () => (global.__torreLlaves ??= buscar().catch((e) => { global.__torreLlaves = undefined; throw e; }));

async function buscar(): Promise<Llaves> {
  const {VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY} = process.env;
  if (VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY) return {publicKey: VAPID_PUBLIC_KEY, privateKey: VAPID_PRIVATE_KEY};
  const archivo = path.join(carpetaDatos(), 'vapid.json');
  await fs.mkdir(carpetaDatos(), {recursive: true});
  // `wx` no pisa las que ya existan: cambiarlas dejaría mudos a todos los teléfonos.
  await fs.writeFile(archivo, JSON.stringify(webpush.generateVAPIDKeys()), {flag: 'wx', mode: 0o600}).catch((e) => { if (e.code !== 'EEXIST') throw e; });
  return JSON.parse(await fs.readFile(archivo, 'utf8'));
}

export const enviarPush: Enviar = async (s, carga) => {
  try {
    await webpush.sendNotification({endpoint: s.endpoint, keys: s.claves}, JSON.stringify(carga), {
      vapidDetails: {subject: process.env.APP_URL || 'https://example.com', ...(await llaves())},
      TTL: 12 * 3600, urgency: 'high', topic: carga.id.replaceAll('-', ''), timeout: 8000,
    });
    return 'ok';
  } catch (e) {
    const codigo = (e as {statusCode?: number}).statusCode;
    if (codigo === 404 || codigo === 410) return 'muerta';
    throw new Error(codigo ? `el servicio respondió ${codigo}` : (e as Error).message);
  }
};
