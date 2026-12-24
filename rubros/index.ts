import {ferreteria} from './ferreteria.ts';
import {hotelEventos} from './hotel-eventos.ts';
import type {Rubro} from './tipos.ts';

export const RUBROS: Record<string, Rubro> = {[hotelEventos.clave]: hotelEventos, [ferreteria.clave]: ferreteria};

const llano = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

/** Las áreas que suele cubrir un puesto. Es una sugerencia para empezar: Gerencia la cambia en Equipo. */
export function areasDePuesto(rubro: string, puesto: unknown): string[] {
  const p = llano(String(puesto ?? ''));
  return (p && Object.entries(RUBROS[rubro]?.puestos ?? {}).find(([nombre]) => llano(nombre) === p)?.[1]) || [];
}
