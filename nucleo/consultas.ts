import {and, asc, desc, eq, gt, inArray, isNull, lt, ne, notInArray, or, sql} from 'drizzle-orm';
import {alias} from 'drizzle-orm/pg-core';
import type {EstadoTarea, Evidencia} from '../lib/db/schema.ts';
import {
  areas, bitacora, bloqueos, categoriasItem, evidencias, excepciones, operaciones, operacionVersiones, pagos, pushSuscripciones, recursos, reglas, reservas,
  tareas, turnos, usuarioAreas, usuarios, type EstadoOperacion,
} from '../lib/db/schema.ts';
import {directorio} from './avisos.ts';
import {empresaDe, idActor, operacionDe, type Ctx} from './ctx.ts';
import {esperaMin, silencio} from './cumplimiento.ts';
import {ENCARGO} from './reglas.ts';
import {nivelOperacion, nivelTarea, NIVELES, zonaDe, type Nivel} from './semaforo.ts';

// Lecturas para las pantallas. Nada de aquí escribe.

const TERMINADAS = ['verificada', 'cancelada'] as const;
const VIVAS: EstadoOperacion[] = ['tentativa', 'confirmada', 'en_ejecucion', 'por_liquidar'];
const gravedad = (n: Nivel) => NIVELES.indexOf(n);
const tentativaVigente = (ctx: Ctx) => or(ne(operaciones.estado, 'tentativa'), gt(operaciones.expiraEn, ctx.ahora));

/** Una tarea vista de lejos. */
export interface Luz {
  id: string;
  /** regla.tarea: dice qué la detonó. */
  clave: string;
  titulo: string;
  detalle: string | null;
  area: string;
  areaClave: string;
  estado: EstadoTarea;
  nivel: Nivel;
  trabada: boolean;
  activaEn: Date;
  venceEn: Date;
  evidencia: Evidencia;
  contada: number | null;
  requerida: number | null;
  unidad: string | null;
  /** Lo que respondió el área al trabarse: «Faltan 30 vasos». */
  motivo: string | null;
  /** Quien la cerró o la tiene en sus manos. */
  quien: string | null;
  /** Esa persona dijo «yo me encargo». Si no, se la encargaron y falta que confirme. */
  confirmada: boolean;
  /** Se preguntó, se insistió y nadie contesta: hay que mover a alguien. */
  callada: boolean;
  /** La última vez que alguien dio señales de vida sobre ella. */
  respuestaEn: Date | null;
  /** Está hecha, pero nadie ha mirado la foto. */
  porRevisar: boolean;
  /** Alguien de Gerencia ya leyó el pedido de ayuda. */
  atendida: boolean;
}

export interface Franja {
  id: string;
  numero: number;
  clase: string;
  titulo: string;
  cliente: string;
  totalCentavos: number;
  pagadoCentavos: number;
  estado: EstadoOperacion;
  inicio: Date;
  fin: Date;
  cantidad: number;
  expiraEn: Date | null;
  recursos: string[];
  nivel: Nivel;
  /** Lo más grave, en una frase: «Bodega: faltan 30 vasos». */
  motivo: string | null;
  areas: {clave: string; nombre: string; hechas: number; total: number; nivel: Nivel}[];
  luces: Luz[];
}

const hace = alias(usuarios, 'hace');
const pagadoDe = sql<number>`(select coalesce(sum(p.monto_centavos), 0)::int from pagos p where p.operacion_id = operaciones.id)`;

/** Las órdenes sueltas que siguen abiertas, cada una con su única tarea. */
export const encargosAbiertos = (ctx: Ctx) => franjas(ctx, true);

/** Una franja por operación viva: las que vienen y las pasadas que aún tienen tareas abiertas o algo por cobrar. */
export async function franjas(ctx: Ctx, encargos = false): Promise<Franja[]> {
  const {politicas, zonaHoraria} = await empresaDe(ctx);
  const filas = await ctx.db.select({o: operaciones, pagado: pagadoDe}).from(operaciones).where(and(
    eq(operaciones.empresaId, ctx.empresaId), encargos ? eq(operaciones.clase, ENCARGO) : ne(operaciones.clase, ENCARGO), inArray(operaciones.estado, VIVAS), tentativaVigente(ctx),
    or(gt(operaciones.fin, ctx.ahora), gt(operaciones.totalCentavos, pagadoDe), inArray(operaciones.id, ctx.db.select({id: tareas.operacionId}).from(tareas)
      .where(and(eq(tareas.empresaId, ctx.empresaId), notInArray(tareas.estado, [...TERMINADAS]))))),
  )).orderBy(asc(operaciones.inicio));
  const ops = filas.map((f) => ({...f.o, pagado: f.pagado}));
  if (!ops.length) return [];
  const ids = ops.map((o) => o.id);
  const [suyas, ocupan, quien] = await Promise.all([
    ctx.db.select({t: tareas, area: areas.nombre, areaClave: areas.clave, orden: areas.orden, motivo: bloqueos.motivo, atendidoEn: bloqueos.atendidoEn, quien: hace.nombre}).from(tareas)
      .innerJoin(areas, eq(areas.id, tareas.areaId))
      .leftJoin(hace, eq(hace.id, sql`coalesce(${tareas.cerradaPor}, ${tareas.tomadaPor})`))
      .leftJoin(bloqueos, and(eq(bloqueos.tareaId, tareas.id), isNull(bloqueos.resueltoEn)))
      .where(and(inArray(tareas.operacionId, ids), ne(tareas.estado, 'cancelada'))).orderBy(asc(areas.orden), asc(tareas.venceEn)),
    ctx.db.select({operacionId: reservas.operacionId, nombre: recursos.nombre}).from(reservas)
      .innerJoin(recursos, eq(recursos.id, reservas.recursoId)).where(inArray(reservas.operacionId, ids)).orderBy(asc(recursos.orden)), directorio(ctx),
  ]);
  return ops.map((o) => {
    const espera = esperaMin(politicas, o, ctx.ahora);
    const deEsta = suyas.filter((x) => x.t.operacionId === o.id)
      .map((x) => ({
        ...x, nivel: nivelTarea(x.t, o.inicio, ctx.ahora, zonaDe(o, x.t.critica, politicas.zonaCriticaHoras)),
        callada: ctx.ahora <= x.t.venceEn && silencio(x.t, ctx.ahora, espera, Boolean(x.t.tomadaPor) || quien.cubierta(x.t.areaId), zonaHoraria) === 2,
      }));
    const porArea = new Map<string, Franja['areas'][number]>();
    for (const x of deEsta) {
      const a = porArea.get(x.area) ?? {clave: x.areaClave, nombre: x.area, hechas: 0, total: 0, nivel: 'verde' as Nivel};
      a.total += 1;
      if (x.t.estado === 'verificada') a.hechas += 1;
      a.nivel = nivelOperacion([a.nivel, x.nivel]);
      porArea.set(x.area, a);
    }
    const peor = [...deEsta].sort((a, b) => gravedad(b.nivel) - gravedad(a.nivel) || Number(b.callada) - Number(a.callada))[0];
    const motivo = !peor || peor.nivel === 'verde' ? null
      : `${peor.area}: ${peor.motivo ? peor.motivo.toLowerCase() : ctx.ahora > peor.t.venceEn ? `sin confirmar «${peor.t.titulo}»` : peor.callada ? `nadie responde por «${peor.t.titulo}»` : `pendiente «${peor.t.titulo}»`}`;
    return {
      id: o.id, numero: o.numero, clase: o.clase, titulo: o.titulo, cliente: o.cliente, totalCentavos: o.totalCentavos, pagadoCentavos: o.pagado, estado: o.estado, inicio: o.inicio, fin: o.fin, cantidad: o.cantidad,
      expiraEn: o.expiraEn, recursos: ocupan.filter((r) => r.operacionId === o.id).map((r) => r.nombre),
      nivel: nivelOperacion(deEsta.map((x) => x.nivel)), motivo, areas: [...porArea.values()],
      luces: deEsta.map((x) => ({
        id: x.t.id, clave: x.t.clave, titulo: x.t.titulo, detalle: x.t.detalle, area: x.area, areaClave: x.areaClave, estado: x.t.estado, nivel: x.nivel,
        trabada: x.t.estado === 'bloqueada' || ctx.ahora > x.t.venceEn, activaEn: x.t.activaEn, venceEn: x.t.venceEn,
        evidencia: x.t.evidencia, contada: x.t.cantidadContada, requerida: x.t.cantidadRequerida, unidad: x.t.unidad, motivo: x.motivo, quien: x.quien,
        confirmada: x.t.tomadaEn !== null, callada: x.callada, respuestaEn: x.t.respuestaEn, porRevisar: x.t.porRevisar, atendida: x.atendidoEn !== null,
      })),
    };
  });
}

const reporta = alias(usuarios, 'reporta');

/** Lo que está trabado, primero lo que ocurre antes. */
export function necesitanAyuda(ctx: Ctx) {
  return ctx.db.select({
    tareaId: tareas.id, titulo: tareas.titulo, motivo: bloqueos.motivo, reportadoEn: bloqueos.reportadoEn, por: reporta.nombre,
    contada: tareas.cantidadContada, requerida: tareas.cantidadRequerida, area: areas.nombre, areaClave: areas.clave,
    operacionId: operaciones.id, operacion: operaciones.titulo, clase: operaciones.clase, inicio: operaciones.inicio,
  }).from(bloqueos)
    .innerJoin(tareas, eq(tareas.id, bloqueos.tareaId)).innerJoin(areas, eq(areas.id, tareas.areaId))
    .innerJoin(operaciones, eq(operaciones.id, tareas.operacionId)).innerJoin(reporta, eq(reporta.id, bloqueos.reportadoPor))
    .where(and(eq(bloqueos.empresaId, ctx.empresaId), isNull(bloqueos.resueltoEn), eq(tareas.estado, 'bloqueada')))
    .orderBy(asc(operaciones.inicio), asc(bloqueos.reportadoEn));
}

/** Áreas con trabajo activo y nadie que haya marcado turno. */
export function areasSinTurno(ctx: Ctx) {
  return ctx.db.select({clave: areas.clave, nombre: areas.nombre, pendientes: sql<number>`count(*)::int`}).from(tareas).innerJoin(areas, eq(areas.id, tareas.areaId))
    .where(and(
      eq(tareas.empresaId, ctx.empresaId), notInArray(tareas.estado, [...TERMINADAS]), sql`${tareas.activaEn} <= ${ctx.ahora.toISOString()}::timestamptz`,
      sql`not exists (select 1 from ${usuarioAreas} ua join ${turnos} tu on tu.usuario_id = ua.usuario_id and tu.fin is null where ua.area_id = ${areas.id})`,
    )).groupBy(areas.id).orderBy(asc(areas.orden));
}

const lasAreas = (ctx: Ctx) => ctx.db.select().from(areas).where(and(eq(areas.empresaId, ctx.empresaId), eq(areas.activa, true))).orderBy(asc(areas.orden));

/** Alguien a quien se le puede encargar algo. Primero quien está en turno. */
export interface Alguien {id: string; nombre: string; enTurno: boolean; areas: string[]}
export async function gente(ctx: Ctx): Promise<Alguien[]> {
  const [todas, quien] = await Promise.all([lasAreas(ctx), directorio(ctx)]);
  return quien.jefes('empleado').map((p) => ({id: p.id, nombre: p.nombre, enTurno: p.enTurno, areas: todas.filter((a) => p.areaIds.includes(a.id)).map((a) => a.clave)}));
}

/** Cada área ahora mismo: quién está y qué tiene entre manos. */
export async function areasAhora(ctx: Ctx, lista: Franja[]) {
  const [todas, quien] = await Promise.all([lasAreas(ctx), directorio(ctx)]);
  return todas.map((a) => ({
    clave: a.clave, nombre: a.nombre, enTurno: quien.area(a.id).filter((p) => p.enTurno).map((p) => p.nombre),
    luces: lista.flatMap((f) => f.luces).filter((l) => l.areaClave === a.clave && l.activaEn <= ctx.ahora && l.estado !== 'verificada'),
  }));
}

const pide = alias(usuarios, 'pide');

export function excepcionesPendientes(ctx: Ctx) {
  return ctx.db.select({
    id: excepciones.id, motivo: excepciones.motivo, en: excepciones.solicitadaEn, por: pide.nombre,
    operacionId: operaciones.id, titulo: operaciones.titulo, cliente: operaciones.cliente, inicio: operaciones.inicio, totalCentavos: operaciones.totalCentavos,
  }).from(excepciones).innerJoin(operaciones, eq(operaciones.id, excepciones.operacionId)).innerJoin(pide, eq(pide.id, excepciones.solicitadaPor))
    .where(and(eq(excepciones.empresaId, ctx.empresaId), eq(excepciones.estado, 'pendiente'))).orderBy(asc(operaciones.inicio));
}

/** Lo que falta cobrar de operaciones confirmadas. */
export async function porCobrar(ctx: Ctx) {
  const filas = await ctx.db.select({
    id: operaciones.id, titulo: operaciones.titulo, cliente: operaciones.cliente, fin: operaciones.fin, via: operaciones.confirmadaVia,
    saldoCentavos: sql<number>`${operaciones.totalCentavos} - coalesce(sum(${pagos.montoCentavos}), 0)::int`,
  }).from(operaciones).leftJoin(pagos, eq(pagos.operacionId, operaciones.id))
    .where(and(eq(operaciones.empresaId, ctx.empresaId), inArray(operaciones.estado, ['confirmada', 'en_ejecucion', 'por_liquidar'])))
    .groupBy(operaciones.id).orderBy(asc(operaciones.fin));
  return filas.filter((f) => f.saldoCentavos > 0);
}

const cierra = alias(usuarios, 'cierra');
const revisa = alias(usuarios, 'revisa');

/** Lo que está en la casa sin ocupar un recurso, como un grupo hospedado. Va en el calendario junto a la ocupación. */
export async function estadias(ctx: Ctx, desde: Date, hasta: Date) {
  return ctx.db.select({id: operaciones.id, clase: operaciones.clase, titulo: operaciones.titulo, estado: operaciones.estado, inicio: operaciones.inicio, fin: operaciones.fin, cantidad: operaciones.cantidad})
    .from(operaciones).leftJoin(reservas, eq(reservas.operacionId, operaciones.id))
    .where(and(eq(operaciones.empresaId, ctx.empresaId), ne(operaciones.clase, ENCARGO), isNull(reservas.id), notInArray(operaciones.estado, ['cancelada', 'expirada']), tentativaVigente(ctx), lt(operaciones.inicio, hasta), gt(operaciones.fin, desde)))
    .orderBy(asc(operaciones.inicio));
}

/** Lo último que pasó en toda la casa, lo haya hecho una persona o el sistema solo. */
export function actividad(ctx: Ctx, cuantos = 6) {
  return ctx.db.select({
    id: bitacora.id, quien: bitacora.actorNombre, solo: sql<boolean>`${bitacora.actorId} is null`, accion: bitacora.accion, detalle: bitacora.detalle, en: bitacora.en,
    operacionId: bitacora.operacionId, operacion: operaciones.titulo, clase: operaciones.clase, areaClave: areas.clave,
  }).from(bitacora).leftJoin(operaciones, eq(operaciones.id, bitacora.operacionId)).leftJoin(tareas, eq(tareas.id, bitacora.tareaId)).leftJoin(areas, eq(areas.id, tareas.areaId))
    .where(eq(bitacora.empresaId, ctx.empresaId)).orderBy(desc(bitacora.id)).limit(cuantos);
}

export async function expediente(ctx: Ctx, id: string) {
  const op = await operacionDe(ctx, id);
  const [{politicas, zonaHoraria}, personas] = await Promise.all([empresaDe(ctx), directorio(ctx)]);
  const [[version], suyos, cobros, pedidos, suyas, fotos, historial] = await Promise.all([
    ctx.db.select().from(operacionVersiones).where(and(eq(operacionVersiones.operacionId, id), eq(operacionVersiones.version, op.versionActual))),
    ctx.db.select({nombre: recursos.nombre}).from(reservas).innerJoin(recursos, eq(recursos.id, reservas.recursoId)).where(eq(reservas.operacionId, id)).orderBy(asc(recursos.orden)),
    ctx.db.select().from(pagos).where(eq(pagos.operacionId, id)).orderBy(asc(pagos.registradoEn)),
    ctx.db.select().from(excepciones).where(eq(excepciones.operacionId, id)).orderBy(desc(excepciones.solicitadaEn)),
    ctx.db.select({t: tareas, area: areas.nombre, areaClave: areas.clave, cerro: cierra.nombre, quien: hace.nombre, reviso: revisa.nombre, bloqueo: bloqueos.motivo, atendidoEn: bloqueos.atendidoEn}).from(tareas).innerJoin(areas, eq(areas.id, tareas.areaId))
      .leftJoin(cierra, eq(cierra.id, tareas.cerradaPor)).leftJoin(revisa, eq(revisa.id, tareas.revisadaPor)).leftJoin(hace, eq(hace.id, sql`coalesce(${tareas.cerradaPor}, ${tareas.tomadaPor})`)).leftJoin(bloqueos, and(eq(bloqueos.tareaId, tareas.id), isNull(bloqueos.resueltoEn)))
      .where(eq(tareas.operacionId, id)).orderBy(asc(areas.orden), asc(tareas.activaEn), asc(tareas.titulo)),
    ctx.db.select({id: evidencias.id, tareaId: evidencias.tareaId}).from(evidencias).innerJoin(tareas, eq(tareas.id, evidencias.tareaId)).where(eq(tareas.operacionId, id)).orderBy(desc(evidencias.subidaEn)),
    ctx.db.select().from(bitacora).where(and(eq(bitacora.empresaId, ctx.empresaId), eq(bitacora.operacionId, id))).orderBy(desc(bitacora.id)),
  ]);
  return {
    op, datos: version.datos, recursos: suyos.map((r) => r.nombre), pagos: cobros, pagadoCentavos: cobros.reduce((s, p) => s + p.montoCentavos, 0),
    excepcion: pedidos[0] ?? null, historial, politicas,
    tareas: suyas.map((x) => ({
      ...x.t, area: x.area, areaClave: x.areaClave, cerro: x.cerro, quien: x.quien, reviso: x.reviso, confirmada: x.t.tomadaEn !== null, atendida: x.atendidoEn !== null, bloqueo: x.bloqueo,
      callada: ctx.ahora <= x.t.venceEn && silencio(x.t, ctx.ahora, esperaMin(politicas, op, ctx.ahora), Boolean(x.t.tomadaPor) || personas.cubierta(x.t.areaId), zonaHoraria) === 2, fotos: fotos.filter((f) => f.tareaId === x.t.id).map((f) => f.id),
      nivel: nivelTarea(x.t, op.inicio, ctx.ahora, zonaDe(op, x.t.critica, politicas.zonaCriticaHoras)),
    })),
  };
}

const toma = alias(usuarios, 'toma');
const encarga = alias(usuarios, 'encarga');
const atiende = alias(usuarios, 'atiende');

/** Mi Turno Hoy: las tareas de las áreas que cubre la persona y las que le encargaron de otra. Así el relevo hereda sin que nadie reasigne. */
export async function miTurno(ctx: Ctx) {
  const yo = idActor(ctx);
  const misAreas = await ctx.db.select({id: areas.id, nombre: areas.nombre}).from(usuarioAreas).innerJoin(areas, eq(areas.id, usuarioAreas.areaId))
    .where(eq(usuarioAreas.usuarioId, yo)).orderBy(asc(areas.orden));
  const [abierto] = await ctx.db.select().from(turnos).where(and(eq(turnos.usuarioId, yo), isNull(turnos.fin)));
  const filas = await ctx.db.select({
    t: tareas, area: areas.nombre, areaClave: areas.clave, operacion: operaciones.titulo, clase: operaciones.clase, origen: operaciones.origen, pide: operaciones.cliente, inicio: operaciones.inicio, tomo: toma.nombre, encargo: encarga.nombre,
    bloqueo: bloqueos.motivo, avisadoEn: bloqueos.reportadoEn, atiende: atiende.nombre,
    /** La tiene otra persona que está trabajando ahora: no hace falta que nadie más la haga. */
    deOtro: sql<boolean>`(${tareas.tomadaPor} is distinct from ${yo}::uuid and exists (select 1 from ${turnos} tu where tu.usuario_id = ${tareas.tomadaPor} and tu.fin is null))`,
  }).from(tareas).innerJoin(areas, eq(areas.id, tareas.areaId)).innerJoin(operaciones, eq(operaciones.id, tareas.operacionId))
    .leftJoin(toma, eq(toma.id, tareas.tomadaPor)).leftJoin(encarga, eq(encarga.id, tareas.asignadaPor))
    .leftJoin(bloqueos, and(eq(bloqueos.tareaId, tareas.id), isNull(bloqueos.resueltoEn))).leftJoin(atiende, eq(atiende.id, bloqueos.atendidoPor))
    .where(and(eq(tareas.empresaId, ctx.empresaId), or(inArray(tareas.areaId, misAreas.map((a) => a.id)), eq(tareas.tomadaPor, yo)), notInArray(tareas.estado, [...TERMINADAS])))
    .orderBy(asc(tareas.venceEn), desc(tareas.critica), asc(tareas.titulo));
  // Primero lo que le pidieron a esta persona. Lo que tiene otro o espera a Gerencia va al final: ahí no le toca hacer nada.
  const turno = (f: (typeof filas)[number]) => (f.t.estado === 'bloqueada' ? 3 : f.deOtro ? 2 : f.t.tomadaPor === yo && !f.t.tomadaEn ? 0 : 1);
  const activas = filas.filter((f) => f.t.activaEn <= ctx.ahora).sort((a, b) => turno(a) - turno(b));
  const [{hechas}] = await ctx.db.select({hechas: sql<number>`count(*)::int`}).from(tareas)
    .where(and(eq(tareas.empresaId, ctx.empresaId), eq(tareas.cerradaPor, yo), eq(tareas.estado, 'verificada'), gt(tareas.cerradaEn, abierto?.inicio ?? new Date(ctx.ahora.getTime() - 12 * 3_600_000))));
  return {areas: misAreas, enTurno: Boolean(abierto), hechas, activas, proximas: filas.filter((f) => f.t.activaEn > ctx.ahora)};
}

export interface Cuenta {hechas: number; aTiempo: number}

/** Cómo se ha cumplido, por área y por persona. Es el respaldo de quien hizo su trabajo, no una lista de culpables. */
export async function cumplimiento(ctx: Ctx, dias = 30) {
  const desde = new Date(ctx.ahora.getTime() - dias * 86_400_000);
  const aTiempo = sql<number>`count(*) filter (where ${tareas.cerradaEn} <= ${tareas.venceEn})::int`;
  const [porArea, porPersona, tarde] = await Promise.all([
    ctx.db.select({clave: areas.clave, nombre: areas.nombre, hechas: sql<number>`count(${tareas.id})::int`, aTiempo}).from(areas)
      .leftJoin(tareas, and(eq(tareas.areaId, areas.id), eq(tareas.estado, 'verificada'), gt(tareas.cerradaEn, desde)))
      .where(and(eq(areas.empresaId, ctx.empresaId), eq(areas.activa, true))).groupBy(areas.id).orderBy(asc(areas.orden)),
    ctx.db.select({id: tareas.cerradaPor, hechas: sql<number>`count(*)::int`, aTiempo}).from(tareas)
      .where(and(eq(tareas.empresaId, ctx.empresaId), eq(tareas.estado, 'verificada'), gt(tareas.cerradaEn, desde))).groupBy(tareas.cerradaPor),
    ctx.db.select({clave: areas.clave, n: sql<number>`count(*)::int`}).from(tareas).innerJoin(areas, eq(areas.id, tareas.areaId))
      .where(and(eq(tareas.empresaId, ctx.empresaId), notInArray(tareas.estado, [...TERMINADAS]), lt(tareas.venceEn, ctx.ahora))).groupBy(areas.clave),
  ]);
  return {
    areas: porArea.map((a) => ({...a, atrasadas: tarde.find((t) => t.clave === a.clave)?.n ?? 0})),
    personas: new Map(porPersona.map((p): [string, Cuenta] => [p.id!, {hechas: p.hechas, aTiempo: p.aTiempo}])),
  };
}

export async function equipo(ctx: Ctx) {
  const [personas, cubren, dentro, telefonos] = await Promise.all([
    ctx.db.select().from(usuarios).where(and(eq(usuarios.empresaId, ctx.empresaId), eq(usuarios.perfil, 'empleado'))).orderBy(desc(usuarios.activo), asc(usuarios.nombre)),
    ctx.db.select({usuarioId: usuarioAreas.usuarioId, nombre: areas.nombre}).from(usuarioAreas).innerJoin(areas, eq(areas.id, usuarioAreas.areaId))
      .where(eq(usuarioAreas.empresaId, ctx.empresaId)).orderBy(asc(areas.orden)),
    ctx.db.select({usuarioId: turnos.usuarioId}).from(turnos).where(and(eq(turnos.empresaId, ctx.empresaId), isNull(turnos.fin))),
    ctx.db.selectDistinct({usuarioId: pushSuscripciones.usuarioId}).from(pushSuscripciones).where(eq(pushSuscripciones.empresaId, ctx.empresaId)),
  ]);
  return personas.map((u) => ({
    /** Tiene un teléfono donde le suenan los avisos. Sin eso, solo los ve al abrir la app. */
    telefono: telefonos.some((d) => d.usuarioId === u.id),
    id: u.id, nombre: u.nombre, usuario: u.usuario ?? '', activo: u.activo,
    areas: cubren.filter((c) => c.usuarioId === u.id).map((c) => c.nombre), enTurno: dentro.some((d) => d.usuarioId === u.id),
  }));
}

/** La configuración que necesitan los formularios. */
export async function catalogo(ctx: Ctx) {
  const de = <T extends {empresaId: any}>(t: T) => eq(t.empresaId, ctx.empresaId);
  const [lasAreas, losRecursos, categorias, lasReglas] = await Promise.all([
    ctx.db.select().from(areas).where(and(de(areas), eq(areas.activa, true))).orderBy(asc(areas.orden)),
    ctx.db.select().from(recursos).where(and(de(recursos), eq(recursos.activo, true))).orderBy(asc(recursos.orden)),
    ctx.db.select().from(categoriasItem).where(de(categoriasItem)).orderBy(asc(categoriasItem.orden)),
    ctx.db.select().from(reglas).where(and(de(reglas), eq(reglas.activa, true))).orderBy(asc(reglas.orden)),
  ]);
  return {areas: lasAreas, recursos: losRecursos, categorias, reglas: lasReglas};
}
