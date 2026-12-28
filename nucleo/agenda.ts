import {and, asc, eq, gt, inArray, lt, ne, or} from 'drizzle-orm';
import {alias} from 'drizzle-orm/pg-core';
import {areas, operaciones, operacionVersiones, recursos, reservas, tareas, usuarioAreas, usuarios} from '../lib/db/schema.ts';
import {ErrorNucleo, idActor, operacionDe, type Ctx} from './ctx.ts';
import {ENCARGO, esEncargo} from './reglas.ts';

// El calendario de todo el equipo: qué hay hoy y qué viene, para no tener que ir a preguntarle a recepción ni pedir el cuaderno.
// Lo lee cualquiera, así que se copia campo por campo: aquí no entra ni un precio ni el teléfono del cliente.

export interface EventoDelEquipo {
  id: string;
  titulo: string;
  inicio: Date;
  fin: Date;
  cantidad: number;
  lugares: string[];
  montaje: string | null;
  detalles: {nombre: string; valor: string}[];
  /** Lo que tiene hora: «Almuerzo ejecutivo», 13:30. */
  horas: {que: string; hora: string}[];
  /** Todavía no pagan el anticipo: puede que no se haga. */
  confirmado: boolean;
  /** Lo que le toca al área de quien mira. */
  mio: {id: string; titulo: string; activaEn: Date; venceEn: Date; lista: boolean}[];
}

/** Los eventos que ocupan algún momento de este tramo, del más cercano al más lejano. */
export async function agenda(ctx: Ctx, desde: Date, hasta: Date): Promise<EventoDelEquipo[]> {
  const filas = await ctx.db.select({o: operaciones, datos: operacionVersiones.datos}).from(operaciones)
    .innerJoin(operacionVersiones, and(eq(operacionVersiones.operacionId, operaciones.id), eq(operacionVersiones.version, operaciones.versionActual)))
    .where(and(eq(operaciones.empresaId, ctx.empresaId), ne(operaciones.clase, ENCARGO), lt(operaciones.inicio, hasta), gt(operaciones.fin, desde),
      or(inArray(operaciones.estado, ['confirmada', 'en_ejecucion', 'por_liquidar', 'cerrada']), and(eq(operaciones.estado, 'tentativa'), gt(operaciones.expiraEn, ctx.ahora)))))
    .orderBy(asc(operaciones.inicio), asc(operaciones.titulo)).limit(200);
  if (!filas.length) return [];
  const ids = filas.map((f) => f.o.id);
  const [lugares, mias] = await Promise.all([
    ctx.db.select({operacionId: reservas.operacionId, nombre: recursos.nombre}).from(reservas).innerJoin(recursos, eq(recursos.id, reservas.recursoId)).where(inArray(reservas.operacionId, ids)).orderBy(asc(recursos.orden)),
    ctx.db.select({operacionId: tareas.operacionId, id: tareas.id, titulo: tareas.titulo, activaEn: tareas.activaEn, venceEn: tareas.venceEn, estado: tareas.estado}).from(tareas)
      .innerJoin(usuarioAreas, and(eq(usuarioAreas.areaId, tareas.areaId), eq(usuarioAreas.usuarioId, idActor(ctx))))
      .where(and(inArray(tareas.operacionId, ids), ne(tareas.estado, 'cancelada'))).orderBy(asc(tareas.venceEn)),
  ]);
  return filas.map(({o, datos}) => ({
    id: o.id, titulo: o.titulo, inicio: o.inicio, fin: o.fin, cantidad: o.cantidad, lugares: lugares.filter((l) => l.operacionId === o.id).map((l) => l.nombre), montaje: datos.montaje, detalles: datos.detalles ?? [],
    horas: datos.items.flatMap((i) => (i.hora ? [{que: i.descripcion, hora: i.hora}] : [])).sort((a, b) => a.hora.localeCompare(b.hora)), confirmado: o.estado !== 'tentativa',
    mio: mias.filter((t) => t.operacionId === o.id).map(({id, titulo, activaEn, venceEn, estado}) => ({id, titulo, activaEn, venceEn, lista: estado === 'verificada'})),
  }));
}

export interface AreaDelEvento {
  clave: string;
  nombre: string;
  tareas: {id: string; titulo: string; activaEn: Date; venceEn: Date; estado: 'lista' | 'tiene' | 'pregunta' | 'ayuda' | 'falta'; quien: string | null}[];
}

const hace = alias(usuarios, 'hace');

/** Quién hace qué en un evento, área por área. Es para coordinarse, no para señalar: dice quién lo tiene y qué falta. */
export async function quienHaceQue(ctx: Ctx, id: string): Promise<AreaDelEvento[]> {
  if (esEncargo(await operacionDe(ctx, id))) throw new ErrorNucleo('Ese expediente no existe.');
  const filas = await ctx.db.select({t: tareas, clave: areas.clave, nombre: areas.nombre, toma: usuarios.nombre, cierra: hace.nombre}).from(tareas).innerJoin(areas, eq(areas.id, tareas.areaId))
    .leftJoin(usuarios, eq(usuarios.id, tareas.tomadaPor)).leftJoin(hace, eq(hace.id, tareas.cerradaPor))
    .where(and(eq(tareas.operacionId, id), ne(tareas.estado, 'cancelada'))).orderBy(asc(areas.orden), asc(tareas.venceEn), asc(tareas.titulo));
  const por = new Map<string, AreaDelEvento>();
  for (const {t, clave, nombre, toma, cierra} of filas) {
    const a = por.get(clave) ?? {clave, nombre, tareas: []};
    a.tareas.push({id: t.id, titulo: t.titulo, activaEn: t.activaEn, venceEn: t.venceEn, estado: t.estado === 'verificada' ? 'lista' : t.estado === 'bloqueada' ? 'ayuda' : !t.tomadaPor ? 'falta' : t.tomadaEn ? 'tiene' : 'pregunta', quien: cierra ?? toma});
    por.set(clave, a);
  }
  return [...por.values()];
}
