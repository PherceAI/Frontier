import type {Politicas, Regla, Vocabulario} from '../nucleo/reglas.ts';

/** Todo lo que cambia entre una industria y otra. El núcleo solo conoce esta forma. */
export interface Rubro {
  clave: string;
  vocabulario: Vocabulario;
  politicas: Politicas;
  areas: {clave: string; nombre: string}[];
  categorias: {clave: string; nombre: string; sinonimos: string[]}[];
  recursos: {tipo: string; nombre: string; capacidad?: number}[];
  /** Las áreas que suele cubrir cada puesto, para no empezar de cero cuando la gente llega de la app central. */
  puestos?: Record<string, string[]>;
  reglas: Regla[];
}
