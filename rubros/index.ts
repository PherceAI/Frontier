import {ferreteria} from './ferreteria.ts';
import {hotelEventos} from './hotel-eventos.ts';
import type {Cruce} from '../nucleo/cruces.ts';
import type {Cotiza, EnElMapa, Rubro} from './tipos.ts';

export const RUBROS: Record<string, Rubro> = {[hotelEventos.clave]: hotelEventos, [ferreteria.clave]: ferreteria};

const llano = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

/** Las áreas que suele cubrir un puesto. Es una sugerencia para empezar: Gerencia la cambia en Equipo. */
export function areasDePuesto(rubro: string, puesto: unknown): string[] {
  const p = llano(String(puesto ?? ''));
  return (p && Object.entries(RUBROS[rubro]?.puestos ?? {}).find(([nombre]) => llano(nombre) === p)?.[1]) || [];
}

/** El área a la que le toca lo que diga una de las otras aplicaciones, si esa área existe en la empresa. */
export const areaDeFuente = (rubro: string, app: string): string | null => RUBROS[rubro]?.fuentes?.[app]?.area ?? null;
export const oidoDe = (rubro: string): Record<string, string[]> => RUBROS[rubro]?.oido ?? {};
export const crucesDe = (rubro: string): Cruce[] => RUBROS[rubro]?.cruces ?? [];
/** Un negocio que no dijo cómo cotiza también puede: escribe qué es y elige de su carta. */
export const cotizaDe = (rubro: string): Cotiza => RUBROS[rubro]?.cotiza ?? {motivos: [], menu: {categoria: '', pregunta: ''}, horas: [], montajes: [], detalles: [], repite: {}};
export const rutinasDeEjemplo = (rubro: string): NonNullable<Rubro['rutinas']> => RUBROS[rubro]?.rutinas ?? [];
export const mapaDe = (rubro: string): EnElMapa => RUBROS[rubro]?.mapa ?? {areas: {}, objetos: {}, montajes: {}, lazos: {detalle: '', colores: {}}};
