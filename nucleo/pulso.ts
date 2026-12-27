import {z} from 'zod';

// Cómo cuenta cada aplicación en qué va. Es lo único que la Torre sabe de ellas: no lee sus datos, escucha lo que dicen.
// El mismo contrato está explicado en la app central (docs/CONECTAR-UNA-APLICACION.md).
// El dinero solo viene en las cifras marcadas y en `monto`. Nunca dentro de un texto: los textos terminan en la orden de cualquiera.

const corto = (n: number) => z.string().transform((s) => s.trim().slice(0, n));
const Nivel = z.enum(['bien', 'atencion', 'urgente']).catch('bien');

const Accion = z.object({
  clave: corto(40), texto: corto(40),
  /** Lo que conviene saber antes de tocarlo. */
  explica: corto(300).optional(),
  datos: z.record(z.string().max(40), z.union([z.string().max(200), z.number(), z.boolean()])).catch({}),
});

export const Pulso = z.object({
  /** Cómo va, en una frase: «Quedan 84 piezas por lavar». */
  frase: corto(180),
  nivel: Nivel,
  cifras: z.array(z.object({nombre: corto(40), valor: corto(20), nivel: Nivel.optional(), dinero: z.boolean().optional().catch(undefined)})).max(6).catch([]),
  /** Lo que espera a alguien. `clave` no cambia mientras sea el mismo asunto. */
  pendientes: z.array(z.object({
    clave: corto(80), texto: corto(200), nivel: Nivel, desde: z.string().optional(), ruta: corto(200).optional(),
    /** De cuánto dinero se trata. Solo lo ven Gerencia y Dirección. */
    monto: z.number().optional().catch(undefined),
    /** Cuándo se le recordó a alguien por última vez, si se hizo desde allá o desde aquí. */
    avisado: z.iso.datetime({offset: true}).optional().catch(undefined),
    /** Lo que esa aplicación sabe hacer con esto. `datos` es suyo: la Torre lo devuelve tal como llegó. */
    acciones: z.array(Accion).max(3).catch([]).default([]),
  })).max(40).catch([]),
  /** Lo que le toca hoy a cada persona allá. `id` ya viene como la conoce la Torre. */
  personas: z.array(z.object({id: z.string(), texto: corto(200), faltan: z.number().int().min(0), hechas: z.number().int().min(0).catch(0), ruta: corto(200).optional()})).max(300).catch([]),
  /** Lo último que pasó. */
  hechos: z.array(z.object({clave: corto(120), en: z.iso.datetime({offset: true}), quien: corto(80).nullable().catch(null), texto: corto(200)})).max(30).catch([]),
});
export type Pulso = z.infer<typeof Pulso>;
export type NivelPulso = Pulso['nivel'];
