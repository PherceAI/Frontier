import {and, asc, desc, eq, inArray} from 'drizzle-orm';
import {evidencias, operacionVersiones, reglas, tareas, type DatosVersion} from '../lib/db/schema.ts';
import {actividad, areasAhora, excepcionesPendientes, franjas, gente, necesitanAyuda, type Franja} from './consultas.ts';
import type {Ctx} from './ctx.ts';
import {etapaDe, type Etapa} from './etapas.ts';
import type {Regla} from './reglas.ts';

// Lo que ve quien coordina: en qué etapa va cada cosa y qué detonó cada tarea. Solo lee.

/** Un motivo por el que hay trabajo: algo que se acordó, cuánta gente viene o cómo se paga. */
export interface Origen {
  clave: string;
  tipo: 'item' | 'cantidad' | 'siempre' | 'via';
  categoria: string | null;
  /** Lo acordado con el cliente que cae en esta regla. */
  items: DatosVersion['items'];
  tareaIds: string[];
}

/**
 * De lo acordado a las tareas: «micrófono» → pilas y prueba de sonido.
 * Lo que nadie tiene a cargo sale con `tareaIds` vacío: es lo que después se reclama al pagar.
 */
export function cadena(items: DatosVersion['items'], reglas: Pick<Regla, 'clave' | 'condicion'>[], luces: {id: string; clave: string}[]): Origen[] {
  const deRegla = (clave: string) => luces.filter((l) => l.clave.split('.')[0] === clave).map((l) => l.id);
  const conTareas = reglas.map((r) => ({r, tareaIds: deRegla(r.clave)})).filter((x) => x.tareaIds.length);
  const porCategoria = new Map<string | null, DatosVersion['items']>();
  for (const i of items) porCategoria.set(i.categoria, [...(porCategoria.get(i.categoria) ?? []), i]);
  const acordado = [...porCategoria].map(([categoria, suyos]): Origen => ({
    clave: `item:${categoria}`, tipo: 'item', categoria, items: suyos,
    tareaIds: conTareas.filter(({r}) => r.condicion.tipo === 'item' && r.condicion.categoria === categoria).flatMap((x) => x.tareaIds),
  }));
  const demas = conTareas.filter(({r}) => r.condicion.tipo !== 'item')
    .map(({r, tareaIds}): Origen => ({clave: r.clave, tipo: r.condicion.tipo, categoria: null, items: [], tareaIds}));
  return [...acordado, ...demas];
}

export interface Vuelo extends Franja {
  etapa: Etapa;
  completo: boolean;
  montaje: string | null;
  notas: string | null;
  contacto: string | null;
  origenes: Origen[];
  /** Fotos de prueba por tarea, la última primero. */
  fotos: Record<string, string[]>;
}

export async function mando(ctx: Ctx) {
  const lista = await franjas(ctx);
  const ids = lista.map((f) => f.id);
  const [areas, ayuda, excepciones, reciente, personas, susReglas, versiones, fotos] = await Promise.all([
    areasAhora(ctx, lista), necesitanAyuda(ctx), excepcionesPendientes(ctx), actividad(ctx), gente(ctx),
    ctx.db.select({clave: reglas.clave, condicion: reglas.condicion}).from(reglas).where(eq(reglas.empresaId, ctx.empresaId)).orderBy(asc(reglas.orden)),
    ids.length ? ctx.db.select({operacionId: operacionVersiones.operacionId, version: operacionVersiones.version, datos: operacionVersiones.datos}).from(operacionVersiones)
      .where(inArray(operacionVersiones.operacionId, ids)).orderBy(asc(operacionVersiones.version)) : [],
    ids.length ? ctx.db.select({id: evidencias.id, tareaId: evidencias.tareaId}).from(evidencias).innerJoin(tareas, eq(tareas.id, evidencias.tareaId))
      .where(and(eq(evidencias.empresaId, ctx.empresaId), inArray(tareas.operacionId, ids))).orderBy(desc(evidencias.subidaEn)) : [],
  ]);
  // Van en orden: la última de cada expediente es la vigente.
  const vigente = new Map(versiones.map((v) => [v.operacionId, v.datos]));
  const vuelos = lista.map((f): Vuelo => {
    const d = vigente.get(f.id)!;
    const suyas = fotos.filter((x) => f.luces.some((l) => l.id === x.tareaId));
    return {
      ...f, ...etapaDe(f, ctx.ahora), montaje: d.montaje, notas: d.notas, contacto: d.contacto, origenes: cadena(d.items, susReglas, f.luces),
      fotos: Object.fromEntries(suyas.map((x) => [x.tareaId, suyas.filter((y) => y.tareaId === x.tareaId).map((y) => y.id)])),
    };
  });
  return {vuelos, areas: areas.map(({clave, nombre, enTurno}) => ({clave, nombre, enTurno})), ayuda, excepciones, actividad: reciente, gente: personas};
}
export type Mando = Awaited<ReturnType<typeof mando>>;
