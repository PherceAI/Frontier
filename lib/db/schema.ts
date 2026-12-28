import {sql} from 'drizzle-orm';
import {
  bigserial, boolean, check, foreignKey, index, integer, jsonb, pgTable, primaryKey, text, timestamp, unique, uniqueIndex, uuid,
} from 'drizzle-orm/pg-core';
import type {Condicion, PlantillaTarea, Politicas, Vocabulario} from '../../nucleo/reglas.ts';
import type {Numeros} from '../../nucleo/numeros.ts';
import type {Pulso} from '../../nucleo/pulso.ts';

// Esquema de las Fases 1 y 2. La explicación completa está en docs/01-base-de-datos.md.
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

export const MEDIOS = ['efectivo', 'transferencia', 'tarjeta'] as const;
export type Medio = (typeof MEDIOS)[number];

const enLista = (valores: readonly string[]) => sql.raw(`(${valores.map((v) => `'${v}'`).join(',')})`);

/** Una línea de lo acordado. Con precio, su valor es `cantidad × precioCentavos`, por cada una de sus `veces`. */
export interface ItemVersion {
  descripcion: string;
  cantidad: number;
  categoria: string | null;
  /** Falta en lo que se anotó sin cotizar. */
  precioCentavos?: number;
  /** La cantidad es la de personas: si vienen más, sube sola. */
  porPersona?: boolean;
  /** De qué se compone, línea por línea: la entrada, el fuerte, la bebida. */
  incluye?: string[];
  /** A qué hora se sirve o se entrega, «13:30». */
  hora?: string;
  /** En una estadía se repite: «2 noches», «3 días». Falta si es una sola vez. */
  veces?: {n: number; de: string};
}

/** Lo que guarda cada versión del expediente. */
export interface DatosVersion {
  /** Falta en las versiones guardadas antes de que existieran las clases. */
  clase?: string;
  titulo: string;
  cliente: string;
  contacto: string | null;
  inicio: string;
  fin: string;
  cantidad: number;
  /** Cuántos de los que vienen son niños. */
  ninos?: number;
  totalCentavos: number;
  /** Descuento (negativo) o recargo sobre la suma de las líneas. */
  ajusteCentavos?: number;
  recursos: string[];
  montaje: string | null;
  /** Lo que hay que respetar al montar: «Color de los listones: Amarillo». */
  detalles?: {nombre: string; valor: string}[];
  notas: string | null;
  items: ItemVersion[];
}

export const empresas = pgTable('empresas', {
  id: id(),
  codigo: text().notNull().unique(),
  nombre: text().notNull(),
  rubro: text().notNull(),
  zonaHoraria: text().notNull().default('America/Guayaquil'),
  vocabulario: jsonb().$type<Vocabulario>().notNull(),
  politicas: jsonb().$type<Politicas>().notNull(),
  /** Última vuelta del vigilante. Si queda vieja, la Torre lo dice en pantalla. */
  revisadaEn: hora(),
  /** Quién encendió el piloto automático; vacío, apagado. Con él la Torre encarga sola lo que nadie contesta (ver nucleo/piloto.ts). */
  pilotoPor: uuid(),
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
  /** Quién es en la app central, si su acceso se maneja desde allá. */
  central: text(),
  creadoEn: hora().notNull().defaultNow(),
}, (t) => [
  unique().on(t.empresaId, t.usuario),
  unique().on(t.empresaId, t.central),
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
  clase: text().notNull().default('principal'),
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
  /** De dónde salió una orden: «rutina:…» o «lavanderia:por-lavar». Así lo mismo no se encarga dos veces. */
  origen: text(),
  /** Quién responde por ella, de la cotización al cobro. Falta en las que se crearon antes de que existiera. */
  responsableId: uuid(),
  /** El cliente la aceptó desde su enlace. Si la versión cambió después, falta que acepte la nueva. */
  aceptadaVersion: integer(),
  aceptadaEn: hora(),
  creadoPor: uuid().notNull(),
  creadoEn: hora().notNull().defaultNow(),
}, (t) => [
  unique().on(t.empresaId, t.numero),
  unique().on(t.empresaId, t.id),
  index('operaciones_por_fecha').on(t.empresaId, t.inicio),
  index('operaciones_por_origen').on(t.empresaId, t.origen),
  foreignKey({columns: [t.empresaId, t.creadoPor], foreignColumns: [usuarios.empresaId, usuarios.id]}),
  foreignKey({columns: [t.empresaId, t.responsableId], foreignColumns: [usuarios.empresaId, usuarios.id]}),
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
  medio: text().$type<Medio>(),
  /** La foto del comprobante, guardada junto a las evidencias. */
  comprobante: text(),
  comprobanteTipo: text(),
  registradoPor: uuid().notNull(),
  registradoEn: hora().notNull(),
  /** Un pago mal anotado no se borra: se anula y deja de sumar. */
  anuladoPor: uuid(),
  anuladoEn: hora(),
}, (t) => [
  aOperacion(t),
  index('pagos_de_operacion').on(t.operacionId),
  check('pagos_monto', sql`${t.montoCentavos} > 0`),
  check('pagos_medio', sql`${t.medio} in ${enLista(MEDIOS)}`),
]);

/** Lo que se ofrece y cuánto vale. Cotizar toma de aquí el precio; lo ya cotizado conserva el suyo. */
export const carta = pgTable('carta', {
  id: id(),
  empresaId: uuid().notNull().references(() => empresas.id),
  nombre: text().notNull(),
  categoria: text(),
  precioCentavos: integer().notNull(),
  porPersona: boolean().notNull().default(false),
  incluye: text().array().notNull().default(sql`'{}'::text[]`),
  orden: integer().notNull().default(0),
  activo: boolean().notNull().default(true),
}, (t) => [unique().on(t.empresaId, t.nombre), check('carta_precio', sql`${t.precioCentavos} >= 0`)]);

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
  /** Lo que hay que mirar una por una antes de darla por hecha. */
  puntos: text().array().notNull().default(sql`'{}'::text[]`),
  activaEn: hora().notNull(),
  venceEn: hora().notNull(),
  margenCorto: boolean().notNull().default(false),
  estado: text().$type<EstadoTarea>().notNull().default('pendiente'),
  versionOperacion: integer().notNull().default(1),
  /** Quien la tiene a cargo. Sin `tomadaEn`, se la encargaron y todavía no ha confirmado. */
  tomadaPor: uuid(),
  tomadaEn: hora(),
  asignadaPor: uuid(),
  /** Dijo «yo voy» y ya no puede, o dejó de contestar: sigue siendo suya hasta que otra persona diga que va. */
  sigueCon: uuid(),
  /** Quienes ya dijeron que no pueden, o no contestaron. A ellos no se les vuelve a preguntar. */
  noPueden: uuid().array().notNull().default(sql`'{}'::uuid[]`),
  /** «En un rato»: a esta hora Torre pregunta si ya está. */
  prometeEn: hora(),
  /** Toda pregunta espera respuesta: si la última pregunta es más nueva que la última respuesta, hay silencio. */
  preguntaEn: hora(),
  respuestaEn: hora(),
  cerradaPor: uuid(),
  cerradaEn: hora(),
  cantidadContada: integer(),
  nota: text(),
  /** Por qué hay que mirarla otra vez: «Personas: 120 → 150». */
  cambio: text(),
  /** Lo que dejó dicho quien salió de turno: «Pepe: conté 80». */
  relevo: text(),
  /** Se cerró con foto y falta que la mire otra persona. */
  porRevisar: boolean().notNull().default(false),
  revisadaPor: uuid(),
  revisadaEn: hora(),
  /** Veces que quien la pidió dijo que no había llegado. */
  reclamos: integer().notNull().default(0),
  /** Quien la pidió dijo que llegó bien. */
  recibidaEn: hora(),
}, (t) => [
  unique().on(t.operacionId, t.clave),
  unique().on(t.empresaId, t.id),
  index('tareas_por_area').on(t.empresaId, t.areaId, t.estado, t.activaEn),
  aOperacion(t),
  foreignKey({columns: [t.empresaId, t.areaId], foreignColumns: [areas.empresaId, areas.id]}),
  check('tareas_estado', sql`${t.estado} in ${enLista(ESTADOS_TAREA)}`),
  check('tareas_evidencia', sql`${t.evidencia} in ${enLista(EVIDENCIAS)}`),
  check('tareas_con_responsable', sql`${t.estado} <> 'en_proceso' or (${t.tomadaPor} is not null and ${t.tomadaEn} is not null)`),
  check('tareas_por_revisar', sql`not ${t.porRevisar} or ${t.estado} = 'verificada'`),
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
  /** «Lo estoy viendo»: quien pidió ayuda sabe que lo leyeron. */
  atendidoPor: uuid(),
  atendidoEn: hora(),
  resueltoPor: uuid(),
  resueltoEn: hora(),
  solucion: text(),
  /** No falta una cosa, falta quién vaya: se resuelve cuando alguien dice «yo voy». */
  sinQuien: boolean().notNull().default(false),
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

/** Cola de avisos. La clave única hace que repetir una vuelta del vigilante no duplique nada. */
export const avisos = pgTable('avisos', {
  id: id(),
  clave: text().notNull().unique(),
  empresaId: uuid().notNull(),
  usuarioId: uuid().notNull(),
  operacionId: uuid(),
  /** De qué tareas habla. Si ya están todas resueltas, no se molesta a nadie. */
  tareaIds: uuid().array().notNull().default(sql`'{}'::uuid[]`),
  nivel: integer().$type<1 | 2 | 3>().notNull(),
  titulo: text().notNull(),
  texto: text().notNull(),
  creadoEn: hora().notNull(),
  enviarDesde: hora().notNull(),
  intentos: integer().notNull().default(0),
  enviadoEn: hora(),
  leidoEn: hora(),
  error: text(),
}, (t) => [
  foreignKey({columns: [t.empresaId, t.usuarioId], foreignColumns: [usuarios.empresaId, usuarios.id]}),
  index('avisos_por_enviar').on(t.enviarDesde).where(sql`${t.enviadoEn} is null`),
  index('avisos_de_persona').on(t.usuarioId, t.creadoEn),
  check('avisos_nivel', sql`${t.nivel} between 1 and 3`),
]);

/** Un teléfono o navegador que aceptó recibir avisos. Es del último que entró en ese aparato. */
export const pushSuscripciones = pgTable('push_suscripciones', {
  endpoint: text().primaryKey(),
  empresaId: uuid().notNull(),
  usuarioId: uuid().notNull(),
  claves: jsonb().$type<{p256dh: string; auth: string}>().notNull(),
  creadaEn: hora().notNull(),
}, (t) => [foreignKey({columns: [t.empresaId, t.usuarioId], foreignColumns: [usuarios.empresaId, usuarios.id]})]);

/** Lo que hay que hacer siempre, sin que nadie se acuerde de pedirlo. Cada día que toca, la Torre crea la orden. */
export const rutinas = pgTable('rutinas', {
  id: id(),
  empresaId: uuid().notNull(),
  areaId: uuid().notNull(),
  /** Siempre la misma persona. Vacío: quien esté en turno en el área. */
  usuarioId: uuid(),
  titulo: text().notNull(),
  detalle: text(),
  evidencia: text().$type<Evidencia>().notNull().default('confirmacion'),
  puntos: text().array().notNull().default(sql`'{}'::text[]`),
  critica: boolean().notNull().default(false),
  /** 0 es domingo. */
  dias: integer().array().notNull(),
  desde: text().notNull(),
  hasta: text().notNull(),
  activa: boolean().notNull().default(true),
  /** El último día que se creó. Repetir una vuelta no la crea dos veces. */
  ultimoDia: text(),
  creadoPor: uuid().notNull(),
  creadoEn: hora().notNull().defaultNow(),
}, (t) => [
  foreignKey({columns: [t.empresaId, t.areaId], foreignColumns: [areas.empresaId, areas.id]}),
  foreignKey({columns: [t.empresaId, t.usuarioId], foreignColumns: [usuarios.empresaId, usuarios.id]}),
  foreignKey({columns: [t.empresaId, t.creadoPor], foreignColumns: [usuarios.empresaId, usuarios.id]}),
  check('rutinas_evidencia', sql`${t.evidencia} in ('confirmacion','foto')`),
]);

/** Las otras aplicaciones de la empresa. Cada una cuenta cómo va; la Torre nunca entra en sus datos. */
export const fuentes = pgTable('fuentes', {
  empresaId: uuid().notNull().references(() => empresas.id),
  clave: text().notNull(),
  nombre: text().notNull(),
  color: text().notNull(),
  url: text(),
  /** El área a la que le toca lo que cuente. */
  areaClave: text(),
  orden: integer().notNull().default(0),
  /** Lo último que contó. Si deja de contestar se conserva, con su hora. */
  pulso: jsonb().$type<Pulso>(),
  vistaEn: hora(),
  revisadaEn: hora().notNull(),
  error: text(),
  /** Cómo se llama cada uno de los números que cuenta por día (ver `numerosDia`). */
  numeros: jsonb().$type<Numeros>(),
}, (t) => [primaryKey({columns: [t.empresaId, t.clave]})]);

/** Los números de cada día de las otras aplicaciones, tal como los contaron. Con esta historia la Torre compara y cruza. */
export const numerosDia = pgTable('numeros_dia', {
  empresaId: uuid().notNull().references(() => empresas.id),
  fuente: text().notNull(),
  /** El día de la empresa, «2026-12-26». */
  dia: text().notNull(),
  valores: jsonb().$type<Record<string, number>>().notNull(),
}, (t) => [primaryKey({columns: [t.empresaId, t.fuente, t.dia]})]);
