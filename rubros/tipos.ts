import type {Cruce} from '../nucleo/cruces.ts';
import type {Politicas, Regla, Vocabulario} from '../nucleo/reglas.ts';

/** Todo lo que cambia entre una industria y otra. El núcleo solo conoce esta forma. */
/** Cómo se cotiza en este negocio: qué se pregunta y qué se ofrece con un toque. */
export interface Cotiza {
  /** Qué es: da el nombre y decide la clase. */
  motivos: {texto: string; /** Cómo se llama ya apuntado, si es más corto. */ nombre?: string; clase?: string}[];
  /** Lo que se elige en su propio paso, porque lleva hora y de qué se compone. */
  menu: {categoria: string; pregunta: string};
  horas: string[];
  montajes: string[];
  detalles: {nombre: string; opciones: string[]}[];
  /** En una estadía, lo que se cobra cada noche o cada día, por categoría: «noches», «días». */
  repite: Record<string, string>;
}

/** Cómo se ve la casa por dentro: qué áreas trabajan en cada clase de zona y qué cosa aparece en un salón cuando su tarea está lista. */
export interface EnElMapa {
  /** Por tipo de zona, las áreas que trabajan ahí. */
  areas: Record<string, string[]>;
  /** Por `regla.tarea`: el objeto que se dibuja y cómo se llama en corto. */
  objetos: Record<string, {objeto: string; nombre: string}>;
  /** Cómo se acomoda cada montaje: «redondas», «u», «auditorio», «escuela», «imperial», «pie». */
  montajes: Record<string, string>;
  /** El detalle del evento que da el color de los lazos, y cada color. */
  lazos: {detalle: string; colores: Record<string, string>};
}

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
  /** Las otras aplicaciones de la empresa: a qué área le toca lo que cada una tenga pendiente. */
  fuentes?: Record<string, {area: string}>;
  /** Qué números vale la pena comparar y cruzar entre las aplicaciones, y qué puede haber detrás. */
  cruces?: Cruce[];
  /** Otras formas de nombrar un área al hablarle a la Torre: «los cuartos» es Habitaciones. */
  oido?: Record<string, string[]>;
  cotiza?: Cotiza;
  mapa?: EnElMapa;
  /** Rutinas para empezar con un toque. Ninguna se crea sola. `dias`: 0 es domingo. */
  rutinas?: {titulo: string; area: string; evidencia: 'confirmacion' | 'foto'; puntos: string[]; dias: number[]; desde: string; hasta: string}[];
}
