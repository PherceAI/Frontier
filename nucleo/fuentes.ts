import {and, asc, eq, inArray, notInArray} from 'drizzle-orm';
import {z} from 'zod';
import {areas, fuentes, operaciones, tareas, usuarios} from '../lib/db/schema.ts';
import {enTransaccion, type Ctx} from './ctx.ts';
import {Pulso} from './pulso.ts';

// Los sentidos de la Torre: lo último que contó cada aplicación. Si una deja de contestar se dice, y no se inventa nada.

const MIN = 60_000;
/** Con más de este tiempo sin oírla, lo que dijo ya no vale como «ahora». */
const FRESCO_MIN = 6;

/** Lo que contesta la app central cuando la Torre pregunta por todas. */
export const Pulsos = z.object({
  aplicaciones: z.array(z.object({
    id: z.string().max(40), nombre: z.string().max(60), color: z.string().max(20).catch('#5b6b62'), url: z.string().max(200).nullable().catch(null),
    /** `nueva`: todavía no sabe contar cómo va. */
    estado: z.enum(['ok', 'nueva', 'error']), error: z.string().max(200).nullish().catch(null), pulso: z.unknown().optional(),
  })).max(20),
});
export type Pulsos = z.infer<typeof Pulsos>;

/** `areaDe`: a qué área le toca lo de cada aplicación. Lo dice el rubro. */
export async function guardarPulsos(ctx: Ctx, entrada: Pulsos, areaDe: (app: string) => string | null = () => null): Promise<void> {
  await enTransaccion(ctx, async (tx) => {
    const claves = entrada.aplicaciones.map((a) => a.id);
    await tx.db.delete(fuentes).where(and(eq(fuentes.empresaId, tx.empresaId), claves.length ? notInArray(fuentes.clave, claves) : undefined));
    for (const [orden, a] of entrada.aplicaciones.entries()) {
      const leido = a.estado === 'ok' ? Pulso.safeParse(a.pulso) : null;
      const error = leido?.success ? null : a.estado === 'nueva' ? 'nueva' : a.estado === 'ok' ? 'no se entiende lo que contestó' : a.error || 'no contesta';
      const fila = {nombre: a.nombre, color: a.color, url: a.url, areaClave: areaDe(a.id), orden, revisadaEn: tx.ahora, error, ...(leido?.success && {pulso: leido.data, vistaEn: tx.ahora})};
      await tx.db.insert(fuentes).values({empresaId: tx.empresaId, clave: a.id, ...fila}).onConflictDoUpdate({target: [fuentes.empresaId, fuentes.clave], set: fila});
    }
  });
}

/** Nadie contestó por ninguna: se conserva lo último, con su hora. */
export async function sinPulsos(ctx: Ctx, error: string): Promise<void> {
  await ctx.db.update(fuentes).set({revisadaEn: ctx.ahora, error: error.slice(0, 200)}).where(eq(fuentes.empresaId, ctx.empresaId));
}

export interface Fuente {
  clave: string;
  nombre: string;
  color: string;
  url: string | null;
  /** El área a la que le toca lo que cuente. */
  areaClave: string | null;
  /** `viva`: es lo de ahora. `callada`: contestaba y dejó de hacerlo. `nueva`: todavía no sabe contar cómo va. */
  estado: 'viva' | 'callada' | 'nueva';
  vistaEn: Date | null;
  pulso: Pulso | null;
}

export async function fuentesDe(ctx: Ctx): Promise<Fuente[]> {
  const filas = await ctx.db.select().from(fuentes).where(eq(fuentes.empresaId, ctx.empresaId)).orderBy(asc(fuentes.orden));
  return filas.map((f) => ({
    clave: f.clave, nombre: f.nombre, color: f.color, url: f.url, areaClave: f.areaClave, vistaEn: f.vistaEn, pulso: f.pulso,
    estado: !f.pulso ? (f.error === 'nueva' ? 'nueva' : 'callada') : f.vistaEn && ctx.ahora.getTime() - f.vistaEn.getTime() <= FRESCO_MIN * MIN ? 'viva' : 'callada',
  }));
}

/** Lo que se puede hacer con un pendiente, sin los datos de adentro: esos no salen del servidor. */
export const accionesDe = (p: Pulso['pendientes'][number]) => p.acciones.map(({clave, texto, explica}) => ({clave, texto, explica: explica ?? null}));

export const origenDe = (fuente: string, pendiente: string) => `${fuente}:${pendiente}`;

/** De lo que está pendiente en las otras aplicaciones, qué ya se convirtió en una orden y quién la tiene. */
export async function yaEncargado(ctx: Ctx, origenes: string[]) {
  if (!origenes.length) return new Map<string, {operacionId: string; quien: string | null; area: string}>();
  const filas = await ctx.db.select({origen: operaciones.origen, operacionId: operaciones.id, quien: usuarios.nombre, area: areas.nombre}).from(operaciones)
    .innerJoin(tareas, eq(tareas.operacionId, operaciones.id)).innerJoin(areas, eq(areas.id, tareas.areaId)).leftJoin(usuarios, eq(usuarios.id, tareas.tomadaPor))
    .where(and(eq(operaciones.empresaId, ctx.empresaId), inArray(operaciones.origen, origenes), eq(operaciones.estado, 'confirmada')));
  return new Map(filas.map(({origen, ...x}) => [origen!, x]));
}

/** Lo que una persona tiene pendiente en las otras aplicaciones, según ellas mismas. Solo lo que sigue siendo de ahora. */
export const loMioEnOtras = (lista: Fuente[], usuarioId: string) => lista.filter((f) => f.estado === 'viva')
  .flatMap((f) => f.pulso!.personas.filter((p) => p.id === usuarioId).map((p) => ({app: f.clave, nombre: f.nombre, color: f.color, url: f.url, texto: p.texto, faltan: p.faltan, hechas: p.hechas, ruta: p.ruta ?? null})));
