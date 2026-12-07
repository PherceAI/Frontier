import type {Politicas, Regla, Vocabulario} from '../nucleo/reglas.ts';

/** Todo lo que cambia entre una industria y otra. El núcleo solo conoce esta forma. */
export interface Rubro {
  clave: string;
  vocabulario: Vocabulario;
  politicas: Politicas;
  areas: {clave: string; nombre: string}[];
  categorias: {clave: string; nombre: string; sinonimos: string[]}[];
  recursos: {tipo: string; nombre: string; capacidad?: number}[];
  reglas: Regla[];
}
