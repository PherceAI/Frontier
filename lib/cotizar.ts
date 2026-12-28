import type {ItemVersion} from './db/schema.ts';
import {sumarDias} from './fechas.ts';

// Lo que se va respondiendo al cotizar, una pregunta a la vez. Puro: lo usan la pantalla, el servidor y las pruebas.

export interface Borrador {
  clase: string;
  /** Qué es: «Boda». Al cambiar un evento que ya existe, su nombre completo. */
  titulo: string;
  cliente: string;
  contacto: string;
  fecha: string;
  fechaFin: string;
  desde: string;
  hasta: string;
  adultos: number;
  ninos: number;
  recursoIds: string[];
  montaje: string;
  detalles: Record<string, string>;
  notas: string;
  items: ItemVersion[];
  ajusteCentavos: number | null;
}

export const PASOS = ['que', 'quien', 'dia', 'hora', 'personas', 'lugar', 'menu', 'extras', 'montaje', 'nota', 'resumen'] as const;
export type Paso = (typeof PASOS)[number];

/** Un grupo que se hospeda no ocupa un salón ni se monta. */
export const pasosDe = ({sinRecurso, conMenu}: {sinRecurso: boolean; conMenu: boolean}): Paso[] =>
  PASOS.filter((p) => !(sinRecurso && (p === 'lugar' || p === 'montaje')) && !(p === 'menu' && !conMenu));

/** «Boda» y «Familia Paredes» → «Boda Familia Paredes». Si el nombre ya lo dice, se queda igual. */
export function nombreDe(titulo: string, cliente: string): string {
  const [t, c] = [titulo.trim(), cliente.trim()];
  return !c || t.toLowerCase().includes(c.toLowerCase()) ? t : `${t} ${c}`.slice(0, 120);
}

const deNinos = (i: Pick<ItemVersion, 'descripcion'>) => /niñ|infantil/i.test(i.descripcion);

/** Cuántos platos son. Si hay menú de niños, ese es para ellos y los demás para los adultos. */
export function cuantosDe(i: Pick<ItemVersion, 'descripcion' | 'categoria'>, todos: Pick<ItemVersion, 'descripcion' | 'categoria' | 'porPersona'>[], {adultos, ninos}: Pick<Borrador, 'adultos' | 'ninos'>): number {
  if (deNinos(i)) return Math.max(1, ninos || adultos);
  const aparte = ninos > 0 && todos.some((x) => x.porPersona && x.categoria === i.categoria && deNinos(x));
  return Math.max(1, aparte ? adultos : adultos + ninos);
}

/** Cuántas noches se quedan. Lo que no es una estadía no se repite. */
export const nochesDe = ({fecha, fechaFin}: Pick<Borrador, 'fecha' | 'fechaFin'>) => (fecha && fechaFin > fecha ? Math.round((Date.parse(fechaFin) - Date.parse(fecha)) / 86_400_000) : 1);

/**
 * Si vienen más, lo que va por persona sube solo; si se quedan más, también lo que se cobra cada noche (`repite`).
 * Lo que alguien ajustó a mano se respeta.
 */
export function alCambiar(antes: Borrador, cambio: Partial<Borrador>, repite: Record<string, string> = {}): Borrador {
  const b = {...antes, ...cambio};
  if (b.adultos === antes.adultos && b.ninos === antes.ninos && b.items === antes.items && nochesDe(b) === nochesDe(antes)) return b;
  return {...b, items: b.items.map((i) => {
    const era = antes.items.find((x) => x.descripcion === i.descripcion);
    const aMano = !era || era.cantidad !== i.cantidad || era.cantidad !== cuantosDe(era, antes.items, antes);
    const {veces, ...suelto} = i.porPersona && !aMano ? {...i, cantidad: cuantosDe(i, b.items, b)} : i;
    const de = i.categoria ? repite[i.categoria] : undefined;
    const suyas = era && ((era.veces?.n ?? 1) !== (veces?.n ?? 1) || (era.veces?.n ?? 1) !== nochesDe(antes)) ? veces?.n ?? 1 : nochesDe(b);
    const n = Math.min(suyas, nochesDe(b));
    return de && n > 1 ? {...suelto, veces: {n, de}} : suelto;
  })};
}

const min = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3));
export const masHoras = (hora: string, n: number) => { const m = (min(hora) + n * 60) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
/** Cuántas horas dura; si termina antes de empezar, es de madrugada. */
export const horasDe = (desde: string, hasta: string) => ((min(hasta) - min(desde) + 1440) % 1440) / 60 || 24;

/** Qué falta para pasar a la siguiente pregunta, dicho como se lo diría una persona. */
export function faltaEn(p: Paso, b: Borrador, {hoy, estadia}: {hoy: string; estadia: boolean}): string | null {
  switch (p) {
    case 'que': return b.titulo.trim() ? null : 'Elige o escribe qué es.';
    case 'quien': return b.cliente.trim() ? null : 'Escribe el nombre del cliente.';
    case 'dia': return !b.fecha ? 'Toca el día.' : b.fecha < hoy ? 'Ese día ya pasó.' : estadia && !(b.fechaFin > b.fecha) ? 'Toca el día en que se van.' : null;
    case 'hora': return b.desde && b.hasta ? null : 'Pon las dos horas.';
    case 'personas': return b.adultos + b.ninos > 0 ? null : 'Pon cuántas personas vienen.';
    case 'lugar': return b.recursoIds.length ? null : 'Elige dónde será.';
    default: return null;
  }
}

export const VACIO = (clase: string): Borrador => ({
  clase, titulo: '', cliente: '', contacto: '', fecha: '', fechaFin: '', desde: '', hasta: '', adultos: 0, ninos: 0, recursoIds: [], montaje: '', detalles: {}, notas: '', items: [], ajusteCentavos: null,
});

/** Un grupo llega por la tarde y se va por la mañana. */
export const horasDeEstadia = (fecha: string) => ({desde: '14:00', hasta: '11:00', fechaFin: sumarDias(fecha, 1)});

/** 1250 → «12,50», para volver a escribirlo en un campo. */
export const enCampo = (centavos: number) => (centavos % 100 ? (centavos / 100).toFixed(2) : String(centavos / 100)).replace('.', ',');

// ---------- cuentas ----------

type Linea = Pick<ItemVersion, 'cantidad' | 'precioCentavos' | 'veces'>;

export const valorDe = (i: Linea) => i.cantidad * (i.precioCentavos ?? 0) * (i.veces?.n ?? 1);

/** «2 noches», o nada si es una sola vez. */
export const vecesDe = (i: Pick<ItemVersion, 'veces'>) => (i.veces && i.veces.n > 1 ? `${i.veces.n} ${i.veces.de}` : '');

/** «20 × Habitación doble, 2 noches» */
export const cuantoDe = (i: Pick<ItemVersion, 'cantidad' | 'descripcion' | 'veces'>) => [i.cantidad > 1 ? `${i.cantidad} × ${i.descripcion}` : i.descripcion, vecesDe(i)].filter(Boolean).join(', ');

export const totalDe = (items: Linea[], ajusteCentavos = 0) => items.reduce((s, i) => s + valorDe(i), 0) + ajusteCentavos;

/** Lo que hay que dejar para confirmar. */
export const anticipoDe = (totalCentavos: number, pct: number) => Math.ceil((totalCentavos * pct) / 100);

/** ¿Se cotizó línea por línea? Lo que se anotó antes solo trae el total. */
export const conPrecios = (d: {items: Pick<ItemVersion, 'precioCentavos'>[]; ajusteCentavos?: number}) => d.items.some((i) => i.precioCentavos !== undefined) || d.ajusteCentavos !== undefined;
