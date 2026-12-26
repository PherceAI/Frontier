import path from 'node:path';
import {carpetaDatos} from './db/index.ts';
import {firmar, firmaValida, leerPase, llaveEn} from './protocolo.mjs';
import type {Carga} from '../nucleo/avisos.ts';
import {ErrorNucleo} from '../nucleo/ctx.ts';
import type {Contestado, Pedido} from '../nucleo/mandar.ts';

// Conector con la app central de la empresa: una sola puerta desde la que se decide quién entra a cada aplicación (solo servidor).
// Sin CENTRAL_URL no hace nada: la Torre funciona sola, con sus PIN y sus claves.
//
//   CENTRAL_URL=https://…  dirección de la app central; de ahí se lee con qué comprobar que es ella quien habla
//   CENTRAL_NOMBRE=…       cómo la conoce la gente («la app central» si falta)
//   CENTRAL_MODO=convivir  las dos entradas funcionan (por defecto)
//   CENTRAL_MODO=avisar    además, quien entra por la dirección propia ve que hay una sola app
//   CENTRAL_MODO=solo      el equipo entra solo desde la app central; Gerencia y Dirección también pueden con su clave

const APP = 'torre';
const URL_CENTRAL = String(process.env.CENTRAL_URL || '').replace(/\/+$/, '');
const INTERNA = String(process.env.CENTRAL_INTERNA || '').replace(/\/+$/, '') || URL_CENTRAL;
const LLAVE = `${INTERNA}/api/llave`;

export const conectada = /^https?:\/\/[^/\s]+$/.test(URL_CENTRAL);
if (URL_CENTRAL && !conectada) console.warn('[central] CENTRAL_URL debe ser solo la dirección, por ejemplo https://algo.com: no está conectada.');
export const urlCentral = conectada ? URL_CENTRAL : null;
export const nombreCentral = String(process.env.CENTRAL_NOMBRE || '').trim() || 'la app central';
export const modoCentral = conectada && ['avisar', 'solo'].includes(process.env.CENTRAL_MODO || '') ? (process.env.CENTRAL_MODO as 'avisar' | 'solo') : 'convivir';

/** La llave con que la Torre firma sus avisos. Se crea la primera vez y queda junto a las fotos. */
const llave = () => llaveEn(path.join(carpetaDatos(), '_central', 'llave.json'));
export const llavePublica = () => (conectada ? llave().publica : null);

export const llamadaValida = async (firma: string | null, metodo: string, ruta: string, cuerpo: string) => conectada && (await firmaValida(LLAVE, APP, firma, metodo, ruta, cuerpo));
export const leerElPase = async (pase: string | null) => (conectada ? leerPase(LLAVE, APP, pase) : null);

/** Llama a la app central con la firma de la Torre. */
function llamar(que: string, espera: number, cuerpo?: string): Promise<Response> {
  const ruta = `/api/aplicaciones/${APP}/${que}`;
  const metodo = cuerpo === undefined ? 'GET' : 'POST';
  return fetch(INTERNA + ruta, {
    method: metodo, headers: {...(cuerpo !== undefined && {'content-type': 'application/json'}), 'x-zeus-firma': firmar(llave().privada, 'central', metodo, ruta, cuerpo ?? '')}, body: cuerpo, signal: AbortSignal.timeout(espera),
  });
}
async function preguntar(que: string): Promise<unknown> {
  const r = await llamar(que, 20_000);
  if (!r.ok) throw new Error(r.status === 404 ? 'la app central todavía no sabe preguntar' : `la app central respondió ${r.status}`);
  return r.json();
}

/** Cómo van las demás aplicaciones. La central habla con cada una; la Torre no toca sus datos. */
export const pedirPulsos = () => preguntar('pulsos');
/** Los números de cada día de las demás, desde ese día. */
export const pedirDias = (desde: string) => preguntar(`dias?desde=${desde}`);

/** Le pide a otra aplicación que haga algo. Si ella dice que no, su motivo se le muestra a la persona. */
export async function pedirAccion(p: Pedido): Promise<Contestado> {
  if (!conectada) throw new ErrorNucleo('Esta Torre no está conectada a las otras aplicaciones.');
  const r = await llamar('acciones', 12_000, JSON.stringify(p)).catch(() => null);
  const d = await r?.json().catch(() => null);
  if (r?.ok && typeof d?.dice === 'string') return {hecho: d.hecho === true, dice: d.dice.slice(0, 300)};
  throw new ErrorNucleo(typeof d?.error === 'string' ? `${d.error.slice(0, 200).replace(/\.$/, '')}.` : 'No hubo respuesta. Intenta en un momento.');
}

/** Manda el aviso por la app central. Falso: esa persona no tiene ahí un teléfono con avisos. Si la central no contesta, lanza un error y se reintenta. */
export async function avisarPorCentral(usuarioId: string, c: Carga): Promise<boolean> {
  // La etiqueta es el aviso: si se reintenta, reemplaza al anterior en vez de repetirse.
  const r = await llamar('avisos', 15_000, JSON.stringify({para: [usuarioId], titulo: c.titulo, cuerpo: c.texto, ruta: c.ruta, etiqueta: c.id}));
  if (!r.ok) throw new Error(`la app central respondió ${r.status}`);
  return ((await r.json()).entregados ?? []).includes(usuarioId);
}
