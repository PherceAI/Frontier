import {dinero} from '../lib/dinero.ts';

// Cómo se escribe un número con su unidad. Puro: lo usan el servidor y las pantallas.

const numero = new Intl.NumberFormat('es-EC', {maximumFractionDigits: 1});
/** Desde cien dólares los centavos estorban. */
const enDolares = (n: number) => `${n < 0 ? '-' : ''}${dinero(Math.abs(n) >= 100 ? Math.round(Math.abs(n)) * 100 : Math.round(Math.abs(n) * 100))}`;
export const enNumero = (n: number, unidad?: string | null) => unidad === '$' ? enDolares(n) : `${numero.format(Math.abs(n) >= 20 ? Math.round(n) : n)}${unidad === '%' ? ' %' : unidad ? ` ${unidad}` : ''}`;
