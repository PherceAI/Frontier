import {sumarDias} from '../lib/fechas.ts';
import type {Ctx} from './ctx.ts';
import {historia, type Historia} from './numeros.ts';

// Lo que se ve al juntar todo. Cada aplicación conoce su parte; aquí se comparan y se cruzan sus números, con reglas y sin IA.
// Qué vale la pena mirar lo dice el rubro. Aquí solo están las cuentas y dos cuidados:
//   - con pocos días no se afirma nada: se dice cuántos faltan;
//   - que dos cosas coincidan no prueba que una cause la otra: nunca se dice «por culpa de».

/** «lavanderia.bajo»: qué aplicación y cuál de sus números. */
export type Ref = `${string}.${string}`;
export interface Medida {
  de: Ref;
  /** Se divide, día a día: ropa entre habitaciones. */
  entre?: Ref;
  /** «%» multiplica por cien. */
  unidad: string;
  mejor?: 'mas' | 'menos';
  /** Para decirlo en una frase: «quedan {n} sin lavar». */
  dice?: string;
}
interface Comun {
  clave: string;
  titulo: string;
  /** El área a la que se le pediría revisarlo, y cómo se titula esa orden. */
  area: string;
  orden: string;
  mira: Medida;
  /** Qué puede haber detrás cuando sube o cuando baja. */
  si: {sube?: string; baja?: string};
}
export type Cruce = Comun & (
  /** Una cosa contra sí misma: la última semana frente a las cuatro anteriores. */
  | {tipo: 'cambio'}
  /** Dos cosas a la vez: cómo va una los días en que la otra es alta. `hay`: con y sin; `mitad`: por encima y por debajo de lo usual. */
  | {tipo: 'juntos'; cuando: {de: Ref; corte: 'hay' | 'mitad'; alto: string; bajo: string}}
);

export interface Hallazgo {
  clave: string;
  tipo: Cruce['tipo'];
  titulo: string;
  /** `pocos`: todavía no alcanza. `igual`: como siempre, o sin diferencia. `distinto`: vale la pena mirarlo. */
  estado: 'pocos' | 'igual' | 'distinto';
  /** Solo si se sabe hacia dónde conviene. */
  bueno: boolean | null;
  dice: string;
  puede: string | null;
  tiene: number;
  necesita: number;
  /** Las dos cifras que se comparan: lo nuevo o lo alto primero. */
  compara: {nombre: string; valor: number; texto: string; dias: number}[];
  /** Los últimos días, para dibujarlos. */
  puntos: {dia: string; valor: number; texto: string}[];
  area: string;
  orden: string;
}

const RECIENTES = 7;
const ANTERIORES = 28;
/** Lo mínimo para afirmar algo, y cuánta diferencia hace falta para que no sea el vaivén de siempre. */
const MINIMO = {cambio: [4, 10], juntos: [6, 6]} as const;
const CAMBIO = {cambio: 0.2, juntos: 0.15};
const FIRME = 2.6;

const numero = new Intl.NumberFormat('es-EC', {maximumFractionDigits: 1});
export const enNumero = (n: number, unidad?: string | null) => `${numero.format(Math.abs(n) >= 20 ? Math.round(n) : n)}${unidad === '%' ? ' %' : unidad ? ` ${unidad}` : ''}`;
export const media = (v: number[]) => v.reduce((s, x) => s + x, 0) / v.length;

/** ¿La diferencia es más grande que el vaivén normal entre un día y otro? */
function firme(a: number[], b: number[], minimo: number): boolean {
  const [x, y] = [media(a), media(b)];
  const dif = Math.abs(x - y);
  if (!dif || dif < minimo * Math.abs(y || x)) return false;
  const error = Math.sqrt([a, b].reduce((s, v) => s + v.reduce((t, n) => t + (n - media(v)) ** 2, 0) / (v.length - 1) / v.length, 0));
  return dif > FIRME * error;
}

/** Un número por día. Hoy no cuenta: todavía no termina. */
function medir(h: Historia, m: Medida): Map<string, number> | null {
  const serie = (r: Ref) => h.series.find((s) => `${s.fuente}.${s.clave}` === r)?.dias;
  const [arriba, abajo] = [serie(m.de), m.entre && serie(m.entre)];
  if (!arriba || (m.entre && !abajo)) return null;
  const r = new Map<string, number>();
  for (const [dia, n] of arriba) {
    if (dia >= h.hoy) continue;
    const d = abajo ? abajo.get(dia) : 1;
    if (d) r.set(dia, (n / d) * (m.unidad === '%' ? 100 : 1));
  }
  return r;
}
const mediana = (v: number[]) => { const o = [...v].sort((a, b) => a - b); return (o[(o.length - 1) >> 1] + o[o.length >> 1]) / 2; };

export function evaluar(h: Historia, c: Cruce): Hallazgo {
  const {mira} = c;
  const texto = (n: number) => enNumero(n, mira.unidad);
  /** La segunda cifra de una frase no repite la unidad. */
  const solo = (n: number) => enNumero(n, mira.unidad === '%' ? '%' : null);
  const dias = medir(h, mira) ?? new Map<string, number>();
  let grupos: [string, number[]][];
  if (c.tipo === 'cambio') {
    const entre = (desde: number, hasta: number) => [...dias].filter(([d]) => d >= sumarDias(h.hoy, -desde) && d < sumarDias(h.hoy, -hasta)).map(([, n]) => n);
    grupos = [['La última semana', entre(RECIENTES, 0)], ['Lo de siempre', entre(RECIENTES + ANTERIORES, RECIENTES)]];
  } else {
    const otra = medir(h, {de: c.cuando.de, unidad: ''}) ?? new Map<string, number>();
    const comunes = [...dias].filter(([d]) => otra.has(d));
    const corte = c.cuando.corte === 'hay' || !comunes.length ? 0 : mediana(comunes.map(([d]) => otra.get(d)!));
    const alto = ([d]: [string, number]) => otra.get(d)! > corte;
    grupos = [[c.cuando.alto, comunes.filter(alto).map(([, n]) => n)], [c.cuando.bajo, comunes.filter((x) => !alto(x)).map(([, n]) => n)]];
  }
  const [[altoNombre, a], [bajoNombre, b]] = grupos;
  const minimo = MINIMO[c.tipo];
  const necesita = minimo[0] + minimo[1];
  const tiene = Math.min(a.length, minimo[0]) + Math.min(b.length, minimo[1]);
  const base = {
    clave: c.clave, tipo: c.tipo, titulo: c.titulo, tiene, necesita, area: c.area, orden: c.orden, puede: null, bueno: null,
    puntos: [...dias].filter(([d]) => d >= sumarDias(h.hoy, -(RECIENTES + ANTERIORES))).sort(([x], [y]) => x.localeCompare(y)).map(([dia, valor]) => ({dia, valor, texto: texto(valor)})),
    compara: a.length && b.length ? grupos.map(([nombre, v]) => ({nombre, valor: media(v), texto: texto(media(v)), dias: v.length})) : [],
  };
  if (tiene < necesita) return {...base, estado: 'pocos', dice: `Todavía junto datos: tengo ${tiene} de los ${necesita} días que necesito para comparar.`};
  const [x, y] = [media(a), media(b)];
  const distinto = firme(a, b, CAMBIO[c.tipo]);
  const sube = x > y;
  const dice = c.tipo === 'cambio'
    ? distinto ? `${texto(x)} en la última semana. Lo de siempre es ${solo(y)}.` : `${texto(x)}, como siempre.`
    : distinto ? `${altoNombre}, ${(mira.dice ?? '{n}').replace('{n}', texto(x))}; ${bajoNombre}, ${solo(y)}.` : `No se nota diferencia: ${texto(x)} ${altoNombre.charAt(0).toLowerCase()}${altoNombre.slice(1)}, y ${solo(y)} ${bajoNombre}.`;
  return {...base, estado: distinto ? 'distinto' : 'igual', dice, bueno: distinto && mira.mejor ? sube === (mira.mejor === 'mas') : null, puede: distinto ? (sube ? c.si.sube : c.si.baja) ?? null : null};
}

/** Un hallazgo dicho de corrido, sin su título al lado. */
export const enFrase = (h: Hallazgo) => (h.tipo === 'cambio' ? `${h.titulo}: ${h.dice}` : h.dice);

/** Todo lo que el rubro pide mirar. Primero lo que conviene atender, después lo que cambió para bien, y al final lo que sigue igual o no alcanza. */
export function cruzarHistoria(h: Historia, cruces: Cruce[]): Hallazgo[] {
  const peso = (x: Hallazgo) => (x.estado === 'distinto' ? (x.bueno === true ? 1 : 0) : x.estado === 'igual' ? 2 : 3);
  return cruces.map((c) => evaluar(h, c)).sort((a, b) => peso(a) - peso(b));
}
export const cruzar = async (ctx: Ctx, cruces: Cruce[]): Promise<Hallazgo[]> => cruzarHistoria(await historia(ctx), cruces);
