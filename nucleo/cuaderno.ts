import {and, asc, desc, eq, gt, inArray, lt, lte, ne, or, sql, type SQL} from 'drizzle-orm';
import {operaciones, recursos, reservas, type EstadoOperacion} from '../lib/db/schema.ts';
import {exigirPerfil, type Ctx} from './ctx.ts';
import {ENCARGO} from './reglas.ts';

// El cuaderno: lo que está apuntado, día por día. Lleva dinero, así que solo lo lee quien coordina.

export interface Renglon {
  id: string;
  numero: number;
  clase: string;
  titulo: string;
  cliente: string;
  estado: EstadoOperacion;
  inicio: Date;
  fin: Date;
  cantidad: number;
  recursos: string[];
  totalCentavos: number;
  pagadoCentavos: number;
  /** El cliente ya aceptó lo que dice ahora. */
  aceptada: boolean;
  vencida: boolean;
}

// La tabla va escrita: Drizzle quita su nombre a las columnas de un select sencillo y «id» sería el del pago.
const pagado = sql<number>`(select coalesce(sum(p.monto_centavos), 0)::int from pagos p where p.operacion_id = operaciones.id and p.anulado_en is null)`;

async function renglones(ctx: Ctx, filtro: SQL | undefined, orden: SQL[], limite = 200): Promise<Renglon[]> {
  exigirPerfil(ctx, 'gerencia', 'dueno');
  const filas = await ctx.db.select({o: operaciones, pagado}).from(operaciones).where(and(eq(operaciones.empresaId, ctx.empresaId), ne(operaciones.clase, ENCARGO), filtro)).orderBy(...orden).limit(limite);
  if (!filas.length) return [];
  const lugares = await ctx.db.select({operacionId: reservas.operacionId, nombre: recursos.nombre}).from(reservas).innerJoin(recursos, eq(recursos.id, reservas.recursoId))
    .where(inArray(reservas.operacionId, filas.map((f) => f.o.id))).orderBy(asc(recursos.orden));
  return filas.map(({o, pagado}) => ({
    id: o.id, numero: o.numero, clase: o.clase, titulo: o.titulo, cliente: o.cliente, estado: o.estado, inicio: o.inicio, fin: o.fin, cantidad: o.cantidad,
    recursos: lugares.filter((l) => l.operacionId === o.id).map((l) => l.nombre), totalCentavos: o.totalCentavos, pagadoCentavos: pagado,
    aceptada: o.aceptadaVersion === o.versionActual, vencida: o.estado === 'expirada' || (o.estado === 'tentativa' && o.expiraEn! <= ctx.ahora),
  }));
}

const enPie = (ctx: Ctx) => or(inArray(operaciones.estado, ['confirmada', 'en_ejecucion', 'por_liquidar']), and(eq(operaciones.estado, 'tentativa'), gt(operaciones.expiraEn, ctx.ahora)));

/** Lo que viene o está pasando, del más cercano al más lejano. */
export const loQueViene = (ctx: Ctx) => renglones(ctx, and(enPie(ctx), gt(operaciones.fin, ctx.ahora)), [asc(operaciones.inicio)]);

/** Lo que ocupa algún momento de este tramo, también si ya pasó o se cerró. */
export const loQueHayEntre = (ctx: Ctx, desde: Date, hasta: Date) =>
  renglones(ctx, and(or(enPie(ctx), eq(operaciones.estado, 'cerrada')), lt(operaciones.inicio, hasta), gt(operaciones.fin, desde)), [asc(operaciones.inicio)]);

/** Lo que ya pasó y todavía se debe. */
export const loQueSeDebe = (ctx: Ctx) =>
  renglones(ctx, and(inArray(operaciones.estado, ['confirmada', 'en_ejecucion', 'por_liquidar']), lte(operaciones.fin, ctx.ahora), gt(operaciones.totalCentavos, pagado)), [asc(operaciones.fin)]);

const simple = (columna: SQL | typeof operaciones.cliente | typeof operaciones.titulo) => sql`translate(lower(${columna}), 'áéíóúüñ', 'aeiouun')`;

/** Encuentra una cotización por cliente, nombre, teléfono o número, aunque haya vencido o se haya cancelado. La más nueva primero. */
export async function buscarEnCuaderno(ctx: Ctx, texto: string): Promise<Renglon[]> {
  const q = texto.trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').slice(0, 80);
  if (!q) return [];
  const cifras = q.replace(/\D/g, '');
  const soloCifras = cifras.length > 0 && /^[\d\s()+#-]+$/.test(q);
  return renglones(ctx, or(
    sql`strpos(${simple(operaciones.cliente)}, ${q}) > 0`, sql`strpos(${simple(operaciones.titulo)}, ${q}) > 0`,
    soloCifras && cifras.length <= 9 ? eq(operaciones.numero, Number(cifras)) : undefined,
    soloCifras && cifras.length >= 4 ? sql`strpos(regexp_replace(coalesce(${operaciones.contacto}, ''), '[^0-9]', '', 'g'), ${cifras}) > 0` : undefined,
  ), [desc(operaciones.inicio), desc(operaciones.numero)], 30);
}
