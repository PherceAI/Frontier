import {cuantoDe} from '../lib/cotizar.ts';
import {z} from 'zod';
import {plazoDespierto} from './cumplimiento.ts';

// Configuración de cada empresa y motor de derivados. Todo es puro: sin base de datos, sin IA y sin reloj propio.

/** Un tipo de operación dentro del mismo negocio: no se prepara igual un evento de una noche que un grupo de tres días. */
export const Clase = z.object({
  clave: z.string(),
  nombre: z.string(),
  plural: z.string(),
  /** Dura varios días y se pide la fecha de salida. */
  estadia: z.boolean().optional(),
  /** Puede existir sin ocupar un espacio del calendario. */
  sinRecurso: z.boolean().optional(),
  /** Categorías que se ofrecen a un toque al crearla, en ese orden. */
  sugiere: z.array(z.string()).optional(),
});
export type Clase = z.infer<typeof Clase>;

/** La clase de toda operación mientras el rubro no defina otra. */
export const PRINCIPAL = 'principal';

/**
 * Una orden suelta, sin evento detrás: «cambiar el foco de la 204». Es una operación de una sola tarea, para que pase por el
 * mismo ciclo que todo lo demás: se pregunta, se insiste y sube. Su `inicio` es la hora para la que se necesita y su `cliente`, quien la pide.
 */
export const ENCARGO = 'encargo';
export const esEncargo = (o: {clase?: string | null}) => o.clase === ENCARGO;

export const Vocabulario = z.object({
  operacion: z.string(),
  operaciones: z.string(),
  recurso: z.string(),
  recursos: z.string(),
  cantidad: z.string(),
  montaje: z.string(),
  clases: z.array(Clase).optional(),
});
export type Vocabulario = z.infer<typeof Vocabulario>;

export const clasesDe = (v: Vocabulario): Clase[] => (v.clases?.length ? v.clases : [{clave: PRINCIPAL, nombre: v.operacion, plural: v.operaciones}]);

export const Politicas = z.object({
  anticipoPct: z.number().int().min(0).max(100),
  tentativaHoras: z.number().int().positive(),
  preparacionMin: z.number().int().min(0),
  retiroMin: z.number().int().min(0),
  zonaCriticaHoras: z.number().int().positive(),
  aprobadores: z.array(z.enum(['dueno', 'gerencia'])).min(1),
  /** Minutos que se espera una respuesta antes de insistir. `cerca`: dentro de la zona crítica. */
  respuestaMin: z.object({normal: z.number().int().positive(), cerca: z.number().int().positive()}).optional(),
});
export type Politicas = z.infer<typeof Politicas>;

/** Sin `clases`, la regla vale para todas. */
const paraClases = {clases: z.array(z.string()).min(1).optional()};
export const Condicion = z.discriminatedUnion('tipo', [
  z.object({tipo: z.literal('siempre'), ...paraClases}),
  z.object({tipo: z.literal('item'), categoria: z.string(), ...paraClases}),
  z.object({tipo: z.literal('cantidad'), min: z.number().int().positive(), ...paraClases}),
  z.object({tipo: z.literal('via'), via: z.enum(['anticipo', 'excepcion']), ...paraClases}),
]);
export type Condicion = z.infer<typeof Condicion>;

export const PlantillaTarea = z
  .object({
    clave: z.string(),
    area: z.string(),
    titulo: z.string(),
    detalle: z.string().optional(),
    ancla: z.enum(['inicio', 'fin']),
    /** Horas respecto del ancla: negativo es antes, positivo es después. */
    activaH: z.number(),
    venceH: z.number(),
    evidencia: z.enum(['confirmacion', 'numero', 'foto']),
    unidad: z.string().optional(),
    /** Con evidencia «numero»: cuántas unidades por cada persona o unidad de la operación. */
    factor: z.number().positive().optional(),
    critica: z.boolean().default(false),
    /** Con evidencia «confirmacion»: lo que hay que mirar uno por uno antes de cerrar. */
    puntos: z.array(z.string()).default([]),
    sensibleA: z.array(z.enum(['cantidad', 'horario', 'recursos', 'montaje', 'items'])).default([]),
  })
  .refine((t) => t.venceH > t.activaH, 'La tarea tiene que vencer después de activarse')
  .refine((t) => !t.puntos.length || t.evidencia === 'confirmacion', 'Los puntos son para tareas de confirmación')
  .refine((t) => t.evidencia !== 'numero' || (t.factor && t.unidad), 'Una tarea con número necesita factor y unidad');
export type PlantillaTarea = z.infer<typeof PlantillaTarea>;

export interface Regla {
  clave: string;
  nombre: string;
  condicion: Condicion;
  tareas: z.input<typeof PlantillaTarea>[];
}

export interface EntradaReglas {
  clase?: string;
  titulo: string;
  cliente: string;
  inicio: Date;
  fin: Date;
  cantidad: number;
  recursos: string[];
  montaje: string | null;
  detalles?: {nombre: string; valor: string}[];
  items: {descripcion: string; cantidad: number; categoria: string | null; hora?: string; veces?: {n: number; de: string}}[];
  via: 'anticipo' | 'excepcion';
}

export interface Derivado {
  /** regla.tarea: identifica al mismo derivado entre versiones del expediente. */
  clave: string;
  area: string;
  titulo: string;
  detalle: string | null;
  evidencia: PlantillaTarea['evidencia'];
  cantidadRequerida: number | null;
  unidad: string | null;
  critica: boolean;
  sensibleA: string[];
  /** Si nace de algo acordado, de qué tipo: lo que cambie en lo demás no le toca. */
  categoria: string | null;
  puntos: string[];
  activaEn: Date;
  venceEn: Date;
  margenCorto: boolean;
}

const HORA = 3_600_000;
/** Plazo mínimo para una tarea que nace con su vencimiento ya pasado. */
const PLAZO_CORTO_H = 2;

function cumple(c: Condicion, e: EntradaReglas): boolean {
  if (c.clases && !c.clases.includes(e.clase ?? PRINCIPAL)) return false;
  switch (c.tipo) {
    case 'siempre': return true;
    case 'item': return e.items.some((i) => i.categoria === c.categoria);
    case 'cantidad': return e.cantidad >= c.min;
    case 'via': return e.via === c.via;
  }
}

/** Causa → reacción: convierte una operación en sus tareas, con hora de activación y de vencimiento. Con `zona`, ningún plazo cae de madrugada. */
export function explotar(e: EntradaReglas, reglas: Regla[], ahora: Date, zona?: string): Derivado[] {
  return reglas.filter((r) => cumple(r.condicion, e)).flatMap((r) => {
    const c = r.condicion;
    const items = (c.tipo === 'item' ? e.items.filter((i) => i.categoria === c.categoria) : e.items)
      .map((i) => `${cuantoDe(i)}${i.hora ? ` (a las ${i.hora})` : ''}`).join(', ');
    // Quien monta tiene que ver el color sin ir a buscarlo.
    const detalles = (e.detalles ?? []).map((d) => ` ${d.nombre}: ${d.valor}.`).join('');
    return r.tareas.map((cruda): Derivado => {
      const t = PlantillaTarea.parse(cruda);
      const requerida = t.evidencia === 'numero' ? Math.ceil(e.cantidad * t.factor!) : null;
      const textos: Record<string, string> = {
        operacion: e.titulo, cliente: e.cliente, cantidad: String(e.cantidad), recurso: e.recursos.join(' y '),
        montaje: e.montaje || 'Montaje por definir', items, requerida: `${requerida} ${t.unidad}`,
      };
      const llenar = (s: string) => s.replace(/\{(\w+)\}/g, (todo, k) => textos[k] ?? todo);
      const ancla = (t.ancla === 'inicio' ? e.inicio : e.fin).getTime();
      const activa = ancla + t.activaH * HORA;
      let vence = ancla + t.venceH * HORA;
      if (vence <= ahora.getTime()) {
        vence = ahora.getTime() + PLAZO_CORTO_H * HORA;
        if (ancla > ahora.getTime()) vence = Math.min(vence, ancla);
      }
      const activaEn = new Date(Math.max(activa, ahora.getTime()));
      const venceEn = zona ? plazoDespierto(new Date(vence), activaEn, e.inicio, zona) : new Date(vence);
      return {
        clave: `${r.clave}.${t.clave}`, area: t.area, titulo: llenar(t.titulo), detalle: `${t.detalle ? llenar(t.detalle) : ''}${t.sensibleA.includes('montaje') ? detalles : ''}`.trim() || null,
        evidencia: t.evidencia, cantidadRequerida: requerida, unidad: t.unidad ?? null, critica: t.critica, sensibleA: t.sensibleA, categoria: c.tipo === 'item' ? c.categoria : null, puntos: t.puntos.map(llenar),
        activaEn, venceEn, margenCorto: activa < ahora.getTime(),
      };
    });
  });
}
