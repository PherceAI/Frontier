import type {EstadoTarea} from '../lib/db/schema.ts';
import {esEncargo} from './reglas.ts';

export const NIVELES = ['verde', 'amarillo', 'naranja', 'rojo'] as const;
export type Nivel = (typeof NIVELES)[number];

/** Una orden suelta no tiene un evento que se acerque: solo está en zona crítica si se pidió como urgente. */
export const zonaDe = (op: {clase?: string | null}, critica: boolean, horas: number) => (!esEncargo(op) ? horas : critica ? Infinity : -Infinity);

/** El riesgo se calcula al leer, con la hora actual. Nunca se guarda, así que nunca queda viejo. */
export function nivelTarea(
  t: {estado: EstadoTarea; critica: boolean; activaEn: Date; venceEn: Date}, inicio: Date, ahora: Date, zonaCriticaHoras: number,
): Nivel {
  if (t.estado === 'verificada' || t.estado === 'cancelada') return 'verde';
  const enZona = inicio.getTime() - ahora.getTime() <= zonaCriticaHoras * 3_600_000;
  if (t.estado === 'bloqueada') return enZona ? 'rojo' : 'naranja';
  if (ahora > t.venceEn) return enZona && t.critica ? 'rojo' : 'naranja';
  return ahora >= t.activaEn || t.estado === 'reconfirmar' ? 'amarillo' : 'verde';
}

export const nivelOperacion = (niveles: Nivel[]): Nivel => NIVELES[Math.max(0, ...niveles.map((n) => NIVELES.indexOf(n)))];
