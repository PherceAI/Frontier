import {and, eq, gte, inArray, lte, ne, sql} from 'drizzle-orm';
import {z} from 'zod';
import {fuentes, numerosDia, operaciones, tareas} from '../lib/db/schema.ts';
import {fechaLocal, sumarDias} from '../lib/fechas.ts';
import {empresaDe, enTransaccion, exigirPerfil, type Ctx} from './ctx.ts';
import {ENCARGO} from './reglas.ts';

// La memoria de la Torre: los números de cada día de cada aplicación, más los suyos. No los calcula ni los corrige: guarda lo que le cuentan.
// El contrato está explicado en la app central (docs/CONECTAR-UNA-APLICACION.md).

/** Cuánta historia se pide y se mira. */
export const HISTORIA_DIAS = 120;
/** Los números que la Torre pone de lo suyo: eventos y tareas. */
export const PROPIA = 'torre';

const Clave = z.string().max(40);
const Numeros = z.record(Clave, z.object({nombre: z.string().trim().min(1).max(60), unidad: z.string().trim().max(20).optional(), /** Si conviene que suba o que baje. */ mejor: z.enum(['mas', 'menos']).optional().catch(undefined)}));
export type Numeros = z.infer<typeof Numeros>;
const Suyos = z.object({numeros: Numeros, dias: z.record(z.string().regex(/^\d{4}-\d{2}-\d{2}$/), z.record(Clave, z.number()))});
/** Lo que contesta la app central. La aplicación que no cuenta sus días no viene. */
export const Dias = z.object({aplicaciones: z.record(Clave, z.unknown())});
export type Dias = z.infer<typeof Dias>;

/** Lo que una aplicación corrigió de un día pasado también se corrige aquí. Lo que no se entiende se deja fuera, sin tocar a las demás. */
export async function guardarDias(ctx: Ctx, {aplicaciones}: Dias): Promise<void> {
  await enTransaccion(ctx, async (tx) => {
    const hay = new Set((await tx.db.select({clave: fuentes.clave}).from(fuentes).where(eq(fuentes.empresaId, tx.empresaId))).map((f) => f.clave));
    for (const [fuente, dicho] of Object.entries(aplicaciones)) {
      const leido = Suyos.safeParse(dicho);
      if (!leido.success || !hay.has(fuente)) continue;
      await tx.db.update(fuentes).set({numeros: leido.data.numeros}).where(and(eq(fuentes.empresaId, tx.empresaId), eq(fuentes.clave, fuente)));
      const filas = Object.entries(leido.data.dias).map(([dia, valores]) => ({empresaId: tx.empresaId, fuente, dia, valores}));
      if (filas.length) await tx.db.insert(numerosDia).values(filas).onConflictDoUpdate({target: [numerosDia.empresaId, numerosDia.fuente, numerosDia.dia], set: {valores: sql`excluded.valores`}});
    }
  });
}

/** Un número a lo largo de los días. Un día que falta es un día que no se sabe, no un cero. */
export interface Serie {
  fuente: string;
  app: string;
  clave: string;
  nombre: string;
  unidad: string | null;
  mejor: 'mas' | 'menos' | null;
  dias: Map<string, number>;
}
export interface Historia {
  hoy: string;
  series: Serie[];
}

/** Trae dinero: es solo para Gerencia y Dirección. */
export async function historia(ctx: Ctx): Promise<Historia> {
  exigirPerfil(ctx, 'gerencia', 'dueno');
  const e = await empresaDe(ctx);
  const zona = e.zonaHoraria;
  const hoy = fechaLocal(ctx.ahora, zona);
  const desde = sumarDias(hoy, -HISTORIA_DIAS);
  const deEmpresa = eq(operaciones.empresaId, ctx.empresaId);
  const diaDe = (c: typeof operaciones.inicio | typeof tareas.venceEn) => sql<string>`to_char(${c} at time zone ${zona}, 'YYYY-MM-DD')`;
  const [lasFuentes, filas, porEvento, [primera], porTarea] = await Promise.all([
    ctx.db.select({clave: fuentes.clave, nombre: fuentes.nombre, numeros: fuentes.numeros}).from(fuentes).where(eq(fuentes.empresaId, ctx.empresaId)).orderBy(fuentes.orden),
    ctx.db.select().from(numerosDia).where(and(eq(numerosDia.empresaId, ctx.empresaId), gte(numerosDia.dia, desde))).orderBy(numerosDia.dia),
    ctx.db.select({dia: diaDe(operaciones.inicio), n: sql<number>`count(*)::int`}).from(operaciones)
      .where(and(deEmpresa, ne(operaciones.clase, ENCARGO), inArray(operaciones.estado, ['confirmada', 'en_ejecucion', 'por_liquidar', 'cerrada']), lte(operaciones.inicio, ctx.ahora))).groupBy(sql`1`),
    ctx.db.select({en: sql<string | null>`min(least(${operaciones.creadoEn}, ${operaciones.inicio}))`}).from(operaciones).where(and(deEmpresa, ne(operaciones.clase, ENCARGO))),
    ctx.db.select({dia: diaDe(tareas.venceEn), n: sql<number>`count(*)::int`, aTiempo: sql<number>`count(*) filter (where ${tareas.cerradaEn} <= ${tareas.venceEn})::int`}).from(tareas)
      .where(and(eq(tareas.empresaId, ctx.empresaId), ne(tareas.estado, 'cancelada'), lte(tareas.venceEn, ctx.ahora))).groupBy(sql`1`),
  ]);
  const series: Serie[] = lasFuentes.flatMap((f) => Object.entries(f.numeros ?? {}).map(([clave, x]) => ({
    fuente: f.clave, app: f.nombre, clave, nombre: x.nombre, unidad: x.unidad ?? null, mejor: x.mejor ?? null,
    dias: new Map(filas.flatMap((r) => (r.fuente === f.clave && clave in r.valores ? [[r.dia, r.valores[clave]] as const] : []))),
  })));

  const suya = (clave: string, nombre: string, dias: Map<string, number>, mejor: Serie['mejor'] = null) => { if (dias.size) series.push({fuente: PROPIA, app: 'Torre', clave, nombre, unidad: null, mejor, dias}); };
  if (primera.en) {
    // Desde la primera reserva, un día sin eventos sí es un cero: la agenda completa está aquí.
    const inicio = fechaLocal(new Date(primera.en), zona);
    const dias = new Map<string, number>();
    for (let d = inicio > desde ? inicio : desde; d <= hoy; d = sumarDias(d, 1)) dias.set(d, porEvento.find((x) => x.dia === d)?.n ?? 0);
    suya('eventos', `${e.vocabulario.operaciones} del día`, dias);
  }
  const recientes = porTarea.filter((x) => x.dia >= desde).sort((a, b) => a.dia.localeCompare(b.dia));
  suya('tareas', 'Tareas que vencían', new Map(recientes.map((x) => [x.dia, x.n])));
  suya('atiempo', 'Tareas hechas a tiempo', new Map(recientes.map((x) => [x.dia, x.aTiempo])), 'mas');
  return {hoy, series};
}
