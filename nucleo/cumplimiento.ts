import type {EstadoTarea} from '../lib/db/schema.ts';
import {aUtc, fechaLocal, horaLocal, sumarDias} from '../lib/fechas.ts';
import {esEncargo, type Politicas} from './reglas.ts';

// La regla de toda la comunicación: la Torre pregunta y espera respuesta. Si no llega, insiste; si sigue el silencio, sube.
// Puro, sin base de datos: también lo usa el navegador.

const MIN = 60_000;
const ESPERA = {normal: 60, cerca: 15};
/** De noche no se molesta a quien no está en turno. */
export const SILENCIO = {desde: '21:00', hasta: '07:00', tarde: '20:00'};
export const enSilencio = (d: Date, zona: string) => { const h = horaLocal(d, zona); return h >= SILENCIO.desde || h < SILENCIO.hasta; };

/** Lo que tocaría decir de noche se dice la tarde anterior, cuando todavía se puede mover a alguien. */
export function antesDeLaNoche(d: Date, zona: string): Date {
  if (!enSilencio(d, zona)) return d;
  const hoy = fechaLocal(d, zona);
  return aUtc(horaLocal(d, zona) < SILENCIO.hasta ? sumarDias(hoy, -1) : hoy, SILENCIO.tarde, zona)!;
}

/** Con menos margen que este antes del inicio, un plazo no se pasa a la mañana. */
const MARGEN_H = 4;
const MANANA = '09:00';
/** Nadie cumple un plazo a las 6 de la mañana. Pasa a las 09:00 si aún queda margen; si no, a la tarde anterior. Lo que se hace justo antes no se mueve. */
export function plazoDespierto(vence: Date, activa: Date, inicio: Date, zona: string): Date {
  const h = horaLocal(vence, zona);
  if (h < SILENCIO.desde && h >= MANANA) return vence;
  const dia = fechaLocal(vence, zona);
  const manana = aUtc(h < MANANA ? dia : sumarDias(dia, 1), MANANA, zona)!;
  if (inicio.getTime() - manana.getTime() >= MARGEN_H * 60 * MIN) return manana;
  const tarde = aUtc(h < MANANA ? sumarDias(dia, -1) : dia, SILENCIO.tarde, zona)!;
  return tarde > activa ? tarde : vence;
}

/** Una orden suelta se espera según su plazo: si es para dentro de una hora, no se puede insistir dentro de una hora. */
const ORDEN = {min: 5, max: 60, partes: 5};

/** Cuántos minutos se espera una respuesta. Cerca del inicio, menos. */
export function esperaMin(p: Pick<Politicas, 'respuestaMin' | 'zonaCriticaHoras'>, op: {inicio: Date; fin: Date; clase?: string | null; creadoEn?: Date}, ahora: Date): number {
  if (esEncargo(op) && op.creadoEn) return Math.round(Math.min(p.respuestaMin?.normal ?? ORDEN.max, Math.max(ORDEN.min, (op.inicio.getTime() - op.creadoEn.getTime()) / MIN / ORDEN.partes)));
  const cerca = op.fin > ahora && op.inicio.getTime() - ahora.getTime() <= p.zonaCriticaHoras * 60 * MIN;
  return (p.respuestaMin ?? ESPERA)[cerca ? 'cerca' : 'normal'];
}

export interface Seguida {
  estado: EstadoTarea;
  activaEn: Date;
  venceEn: Date;
  preguntaEn: Date | null;
  respuestaEn: Date | null;
}

/** El momento de preguntar cómo va: todavía hay tiempo de arreglarlo. */
const tercio = (t: Pick<Seguida, 'activaEn' | 'venceEn'>) => new Date(t.venceEn.getTime() - (t.venceEn.getTime() - t.activaEn.getTime()) / 3);
export const ultimoTercio = (t: Pick<Seguida, 'activaEn' | 'venceEn'>, ahora: Date) => ahora >= tercio(t);

/** Lo que vence antes de que la persona vuelva a su próximo turno pasa a quien siga. */
export const RELEVO_H = 12;
export const pasaAlRelevo = (t: Pick<Seguida, 'venceEn'>, ahora: Date, horas = RELEVO_H) => t.venceEn.getTime() - ahora.getTime() <= horas * 60 * MIN;

/** Con prisa se vuelve a preguntar a los pocos minutos; con tiempo, a mitad de lo que queda. */
const POCO_MIN = 10;
/** Una orden suelta que alguien ya tiene: cuándo preguntarle «¿ya está?». A la hora que prometió o, si no dijo, a mitad de lo que queda. */
export function preguntaSiYa(t: Seguida & {prometeEn: Date | null}, espera: number): Date | null {
  if (!t.respuestaEn || !respondida(t)) return null;
  if (t.prometeEn && t.prometeEn > t.respuestaEn) return t.prometeEn;
  return new Date(t.respuestaEn.getTime() + Math.max(Math.min(POCO_MIN, espera) * MIN, (t.venceEn.getTime() - t.respuestaEn.getTime()) / 2));
}

/** Ya se fue la mitad del plazo, alguien dijo que no podía y todavía nadie dice que va: Gerencia tiene que saberlo antes de que se pase la hora. */
export const sinNadieSeguro = (t: Pick<Seguida, 'activaEn' | 'venceEn'> & {tomadaEn: Date | null; noPueden: string[]}, ahora: Date) =>
  !t.tomadaEn && t.noPueden.length > 0 && ahora.getTime() >= (t.activaEn.getTime() + t.venceEn.getTime()) / 2;

export const respondida = (t: Pick<Seguida, 'preguntaEn' | 'respuestaEn'>) => t.respuestaEn !== null && (!t.preguntaEn || t.respuestaEn >= t.preguntaEn);

/**
 * 0: todo normal. 1: hay que volver a preguntar. 2: tiene que saberlo Gerencia.
 * Si no hay nadie a quien preguntar, insistir no sirve: se espera al último tercio, cuando todavía se puede mover a alguien.
 */
export function silencio(t: Seguida, ahora: Date, espera: number, hayQuien: boolean, zona: string): 0 | 1 | 2 {
  if (!['pendiente', 'en_proceso', 'reconfirmar'].includes(t.estado) || ahora < t.activaEn || respondida(t)) return 0;
  if (!hayQuien) return ahora >= antesDeLaNoche(tercio(t), zona) ? 2 : 0;
  if (!t.preguntaEn) return 0;
  const min = (ahora.getTime() - t.preguntaEn.getTime()) / MIN;
  return min >= 2 * espera ? 2 : min >= espera ? 1 : 0;
}
