import {avisarPorCentral, conectada} from './central.ts';
import {getDb} from './db/index.ts';
import {empresas} from './db/schema.ts';
import {enviarPush} from './push.ts';
import {repartir} from '../nucleo/avisos.ts';
import {revisar} from '../nucleo/vigilante.ts';

// El reloj de la Torre. Da una vuelta por minuto y otra justo después de cada acción de una persona.

const CADA_MS = 60_000;
const global = globalThis as unknown as {__torreReloj?: NodeJS.Timeout; __torreVuelta?: Promise<void>; __torreOtra?: boolean};

async function dar() {
  const db = await getDb();
  for (const {id} of await db.select({id: empresas.id}).from(empresas)) {
    // Si una empresa falla, las demás siguen vigiladas.
    await revisar({db, empresaId: id, actor: {id: null, nombre: 'Torre', perfil: 'gerencia'}, ahora: new Date()}).catch((e) => console.error('[vigilante]', id, e));
  }
  await repartir(db, enviarPush, new Date(), conectada ? avisarPorCentral : undefined);
}

/** Nunca hay dos vueltas a la vez. Si piden otra mientras tanto, se da una más al terminar. */
export function vuelta(): Promise<void> {
  if (global.__torreVuelta) { global.__torreOtra = true; return global.__torreVuelta; }
  global.__torreVuelta = (async () => {
    do { global.__torreOtra = false; await dar().catch((e) => console.error('[vigilante]', e)); } while (global.__torreOtra);
  })().finally(() => { global.__torreVuelta = undefined; });
  return global.__torreVuelta;
}

export function arrancarVigilante() {
  clearInterval(global.__torreReloj);
  global.__torreReloj = setInterval(vuelta, CADA_MS);
  void vuelta();
}
