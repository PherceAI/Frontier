import {sql} from 'drizzle-orm';
import {
  bigserial, boolean, check, foreignKey, index, integer, jsonb, pgTable, primaryKey, text, timestamp, unique, uniqueIndex, uuid,
} from 'drizzle-orm/pg-core';
import type {Condicion, PlantillaTarea, Politicas, Vocabulario} from '../../nucleo/reglas.ts';

// Esquema de la Fase 1. La explicación completa está en docs/01-base-de-datos.md.
// La restricción contra choques y la bitácora inmutable van en drizzle/0001_garantias.sql.

const id = () => uuid().primaryKey().defaultRandom();
const hora = () => timestamp({withTimezone: true, mode: 'date'});

export const PERFILES = ['dueno', 'gerencia', 'empleado'] as const;
export type Perfil = (typeof PERFILES)[number];

export const ESTADOS_OPERACION = [
  'borrador', 'tentativa', 'confirmada', 'en_ejecucion', 'por_liquidar', 'cerrada', 'expirada', 'cancelada',
] as const;
export type EstadoOperacion = (typeof ESTADOS_OPERACION)[number];

export const ESTADOS_TAREA = ['pendiente', 'en_proceso', 'bloqueada', 'reconfirmar', 'verificada', 'cancelada'] as const;
export type EstadoTarea = (typeof ESTADOS_TAREA)[number];

export const EVIDENCIAS = ['confirmacion', 'numero', 'foto'] as const;
export type Evidencia = (typeof EVIDENCIAS)[number];

const enLista = (valores: readonly string[]) => sql.raw(`(${valores.map((v) => `'${v}'`).join(',')})`);

/** Lo que guarda cada versión del expediente. */
export interface DatosVersion {
  titulo: string;
  cliente: string;
  contacto: string | null;
  inicio: string;
  fin: string;
  cantidad: number;
  totalCentavos: number;
  recursos: string[];
  montaje: string | null;
  notas: string | null;
  items: {descripcion: string; cantidad: number; categoria: string | null}[];
}

export const empresas = pgTable('empresas', {
  id: id(),
  codigo: text().notNull().unique(),
  nombre: text().notNull(),
  rubro: text().notNull(),
  zonaHoraria: text().notNull().default('America/Guayaquil'),
  vocabulario: jsonb().$type<Vocabulario>().notNull(),
  politicas: jsonb().$type<Politicas>().notNull(),
  creadoEn: hora().notNull().defaultNow(),
});

export const areas = pgTable('areas', {
  id: id(),
  empresaId: uuid().notNull().references(() => empresas.id),
  clave: text().notNull(),
  nombre: text().notNull(),
  orden: integer().notNull().default(0),
  activa: boolean().notNull().default(true),
}, (t) => [unique().on(t.empresaId, t.clave), unique().on(t.empresaId, t.id)]);

export const usuarios = pgTable('usuarios', {
  id: id(),
  empresaId: uuid().notNull().references(() => empresas.id),
  nombre: text().notNull(),
  perfil: text().$type<Perfil>().notNull(),
  correo: text().unique(),
  claveHash: text(),
  usuario: text(),
  pinHash: text(),
  activo: boolean().notNull().default(true),
  sesionVersion: integer().notNull().default(1),
  fallos: integer().notNull().default(0),
  bloqueadoHasta: hora(),
  creadoEn: hora().notNull().defaultNow(),
}, (t) => [
  unique().on(t.empresaId, t.usuario),
  unique().on(t.empresaId, t.id),
  check('usuarios_perfil', sql`${t.perfil} in ${enLista(PERFILES)}`),
]);

export const usuarioAreas = pgTable('usuario_areas', {
  empresaId: uuid().notNull(),
  usuarioId: uuid().notNull(),
  areaId: uuid().notNull(),
}, (t) => [
  primaryKey({columns: [t.usuarioId, t.areaId]}),
  foreignKey({columns: [t.empresaId, t.usuarioId], foreignColumns: [usuarios.empresaId, usuarios.id]}),
  foreignKey({columns: [t.empresaId, t.areaId], foreignColumns: [areas.empresaId, areas.id]}),
]);

export const turnos = pgTable('turnos', {
  id: id(),
  empresaId: uuid().notNull(),
  usuarioId: uuid().notNull(),
  inicio: hora().notNull(),
  fin: hora(),
}, (t) => [
  uniqueIndex('turno_abierto').on(t.usuarioId).where(sql`${t.fin} is null`),
  foreignKey({columns: [t.empresaId, t.usuarioId], foreignColumns: [usuarios.empresaId, usuarios.id]}),
]);

export const enlacesMagicos = pgTable('enlaces_magicos', {
  id: id(),
  empresaId: uuid().notNull(),
  usuarioId: uuid().notNull(),
  tokenHash: text().notNull().unique(),
  expiraEn: hora().notNull(),
  usadoEn: hora(),
}, (t) => [foreignKey({columns: [t.empresaId, t.usuarioId], foreignColumns: [usuarios.empresaId, usuarios.id]})]);

export const recursos = pgTable('recursos', {
  id: id(),
  empresaId: uuid().notNull().references(() => empresas.id),
  tipo: text().notNull(),
  nombre: text().notNull(),
  capacidad: integer(),
  orden: integer().notNull().default(0),
  activo: boolean().notNull().default(true),
}, (t) => [unique().on(t.empresaId, t.nombre), unique().on(t.empresaId, t.id)]);

export const categoriasItem = pgTable('categorias_item', {
  id: id(),
  empresaId: uuid().notNull().references(() => empresas.id),
  clave: text().notNull(),
  nombre: text().notNull(),
  sinonimos: text().array().notNull().default(sql`'{}'::text[]`),
  orden: integer().notNull().default(0),
}, (t) => [unique().on(t.empresaId, t.clave)]);

export const reglas = pgTable('reglas', {
  id: id(),
  empresaId: uuid().notNull().references(() => empresas.id),
  clave: text().notNull(),
  nombre: text().notNull(),
  condicion: jsonb().$type<Condicion>().notNull(),
  tareas: jsonb().$type<PlantillaTarea[]>().notNull(),
  orden: integer().notNull().default(0),
  activa: boolean().notNull().default(true),
}, (t) => [unique().on(t.empresaId, t.clave)]);

export const operaciones = pgTable('operaciones', {
  id: id(),
  empresaId: uuid().notNull().references(() => empresas.id),
  numero: integer().notNull(),
  titulo: text().notNull(),
  cliente: text().notNull(),
  contacto: text(),
  estado: text().$type<EstadoOperacion>().notNull(),
  inicio: hora().notNull(),
  fin: hora().notNull(),
  cantidad: integer().notNull(),
  totalCentavos: integer().notNull().default(0),
  versionActual: integer().notNull().default(1),
  expiraEn: hora(),
  confirmadaEn: hora(),
  confirmadaVia: text().$type<'anticipo' | 'excepcion'>(),
  creadoPor: uuid().notNull(),
  creadoEn: hora().notNull().defaultNow(),
}, (t) => [
  unique().on(t.empresaId, t.numero),
  unique().on(t.empresaId, t.id),
  index('operaciones_por_fecha').on(t.empresaId, t.inicio),
  foreignKey({columns: [t.empresaId, t.creadoPor], foreignColumns: [usuarios.empresaId, usuarios.id]}),
  check('operaciones_estado', sql`${t.estado} in ${enLista(ESTADOS_OPERACION)}`),
  check('operaciones_horario', sql`${t.fin} > ${t.inicio}`),
  check('operaciones_cantidad', sql`${t.cantidad} > 0`),
  check('operaciones_total', sql`${t.totalCentavos} >= 0`),
]);

const aOperacion = (t: {empresaId: any; operacionId: any}) =>
  foreignKey({columns: [t.empresaId, t.operacionId], foreignColumns: [operaciones.empresaId, operaciones.id]});

export const operacionVersiones = pgTable('operacion_versiones', {
  id: id(),
  empresaId: uuid().notNull(),
  operacionId: uuid().notNull(),
  version: integer().notNull(),
  datos: jsonb().$type<DatosVersion>().notNull(),
  motivo: text(),
  creadoPor: uuid().notNull(),
  creadoEn: hora().notNull().defaultNow(),
}, (t) => [unique().on(t.operacionId, t.version), aOperacion(t)]);

export const reservas = pgTable('reservas', {
  id: id(),
  empresaId: uuid().notNull(),
  operacionId: uuid().notNull(),
  recursoId: uuid().notNull(),
  desde: hora().notNull(),
  hasta: hora().notNull(),
  activa: boolean().notNull().default(true),
}, (t) => [
  aOperacion(t),
  foreignKey({columns: [t.empresaId, t.recursoId], foreignColumns: [recursos.empresaId, recursos.id]}),
  check('reservas_horario', sql`${t.hasta} > ${t.desde}`),
]);

export const pagos = pgTable('pagos', {
  id: id(),
  empresaId: uuid().notNull(),
  operacionId: uuid().notNull(),
  montoCentavos: integer().notNull(),
  referencia: text(),
  registradoPor: uuid().notNull(),
  registradoEn: hora().notNull(),
}, (t) => [aOperacion(t), check('pagos_monto', sql`${t.montoCentavos} > 0`)]);

export const excepciones = pgTable('excepciones', {
  id: id(),
  empresaId: uuid().notNull(),
  operacionId: uuid().notNull(),
  tipo: text().notNull(),
  motivo: text().notNull(),
  estado: text().$type<'pendiente' | 'aprobada' | 'rechazada'>().notNull(),
  solicitadaPor: uuid().notNull(),
  solicitadaEn: hora().notNull(),
  resueltaPor: uuid(),
  resueltaEn: hora(),
  nota: text(),
}, (t) => [
  aOperacion(t),
  uniqueIndex('excepcion_pendiente').on(t.operacionId).where(sql`${t.estado} = 'pendiente'`),
]);

export const tareas = pgTable('tareas', {
  id: id(),
  empresaId: uuid().notNull(),
  operacionId: uuid().notNull(),
  areaId: uuid().notNull(),
  clave: text().notNull(),
  titulo: text().notNull(),
  detalle: text(),
  evidencia: text().$type<Evidencia>().notNull(),
  cantidadRequerida: integer(),
  unidad: text(),
  critica: boolean().notNull().default(false),
  sensibleA: text().array().notNull().default(sql`'{}'::text[]`),
  activaEn: hora().notNull(),
  venceEn: hora().notNull(),
  margenCorto: boolean().notNull().default(false),
  estado: text().$type<EstadoTarea>().notNull().default('pendiente'),
  versionOperacion: integer().notNull().default(1),
  tomadaPor: uuid(),
  cerradaPor: uuid(),
  cerradaEn: hora(),
  cantidadContada: integer(),
  nota: text(),
}, (t) => [
  unique().on(t.operacionId, t.clave),
  unique().on(t.empresaId, t.id),
  index('tareas_por_area').on(t.empresaId, t.areaId, t.estado, t.activaEn),
  aOperacion(t),
  foreignKey({columns: [t.empresaId, t.areaId], foreignColumns: [areas.empresaId, areas.id]}),
  check('tareas_estado', sql`${t.estado} in ${enLista(ESTADOS_TAREA)}`),
  check('tareas_evidencia', sql`${t.evidencia} in ${enLista(EVIDENCIAS)}`),
]);

const aTarea = (t: {empresaId: any; tareaId: any}) =>
  foreignKey({columns: [t.empresaId, t.tareaId], foreignColumns: [tareas.empresaId, tareas.id]});

export const bloqueos = pgTable('bloqueos', {
  id: id(),
  empresaId: uuid().notNull(),
  tareaId: uuid().notNull(),
  motivo: text().notNull(),
  faltante: integer(),
  reportadoPor: uuid().notNull(),
  reportadoEn: hora().notNull(),
  resueltoPor: uuid(),
  resueltoEn: hora(),
  solucion: text(),
}, (t) => [aTarea(t), uniqueIndex('bloqueo_abierto').on(t.tareaId).where(sql`${t.resueltoEn} is null`)]);

export const evidencias = pgTable('evidencias', {
  id: id(),
  empresaId: uuid().notNull(),
  tareaId: uuid().notNull(),
  archivo: text().notNull(),
  tipo: text().notNull(),
  bytes: integer().notNull(),
  subidaPor: uuid().notNull(),
  subidaEn: hora().notNull(),
}, (t) => [aTarea(t)]);

export const bitacora = pgTable('bitacora', {
  id: bigserial({mode: 'number'}).primaryKey(),
  empresaId: uuid().notNull().references(() => empresas.id),
  operacionId: uuid(),
  tareaId: uuid(),
  actorId: uuid(),
  actorNombre: text().notNull(),
  accion: text().notNull(),
  detalle: jsonb().$type<Record<string, unknown>>().notNull(),
  en: hora().notNull(),
  huellaAnterior: text().notNull(),
  huella: text().notNull(),
}, (t) => [index('bitacora_por_operacion').on(t.empresaId, t.operacionId, t.id)]);
