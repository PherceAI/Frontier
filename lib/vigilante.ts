import {avisarPorCentral, conectada, pedirPulsos} from './central.ts';
import {asc} from 'drizzle-orm';
import {getDb} from './db/index.ts';
import {empresas} from './db/schema.ts';
import {enviarPush} from './push.ts';
import {repartir} from '../nucleo/avisos.ts';
import {empresaDe, type Ctx} from '../nucleo/ctx.ts';
import {guardarPulsos, Pulsos, sinPulsos} from '../nucleo/fuentes.ts';
import {revisar} from '../nucleo/vigilante.ts';
import {areaDeFuente} from '../rubros/index.ts';

// El reloj de la Torre. Da una vuelta por minuto y otra justo después de cada acción de una persona.

const CADA_MS = 60_000;
/** Cada cuánto se escucha a las otras aplicaciones. */
const OIR_MS = 45_000;
const global = globalThis as unknown as {__torreOido?: NodeJS.Timeout; __torreOyendo?: boolean; __torreReloj?: NodeJS.Timeout; __torreVuelta?: Promise<void>; __torreOtra?: boolean};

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

/** Escucha a las otras aplicaciones y guarda lo que cuentan. Si la app central no contesta, se conserva lo último con su hora. */
export async function oir(): Promise<void> {
  if (!conectada || global.__torreOyendo) return;
  global.__torreOyendo = true;
  try {
    const db = await getDb();
    // Conectada hay una sola empresa.
    const [e] = await db.select({id: empresas.id}).from(empresas).orderBy(asc(empresas.creadoEn)).limit(1);
    if (!e) return;
    const ctx = (): Ctx => ({db, empresaId: e.id, actor: {id: null, nombre: 'Torre', perfil: 'gerencia'}, ahora: new Date()});
    try {
      const dicho = Pulsos.parse(await pedirPulsos());
      const {rubro} = await empresaDe(ctx());
      await guardarPulsos(ctx(), dicho, (app) => areaDeFuente(rubro, app));
    } catch (err) {
      console.warn('[oido]', (err as Error).message);
      await sinPulsos(ctx(), (err as Error).message);
    }
  } catch (err) {
    console.error('[oido]', err);
  } finally {
    global.__torreOyendo = false;
  }
}

export function arrancarVigilante() {
  clearInterval(global.__torreReloj);
  clearInterval(global.__torreOido);
  global.__torreReloj = setInterval(vuelta, CADA_MS);
  global.__torreOido = setInterval(oir, OIR_MS);
  void vuelta();
  void oir();
}
