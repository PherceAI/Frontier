import {and, asc, eq, gt, isNull, lte, notInArray, sql} from 'drizzle-orm';
import {areas, bloqueos, operaciones, tareas} from '../lib/db/schema.ts';
import {faltan} from '../lib/fechas.ts';
import {areasSinTurno} from './consultas.ts';
import {empresaDe, type Ctx} from './ctx.ts';
import {nivelOperacion, nivelTarea, NIVELES, type Nivel} from './semaforo.ts';

// Lo que la Torre nota sola, con reglas y datos reales. La IA (Fase 3) podrá redactarlo mejor, nunca decidirlo.

const HORA = 3_600_000;
const PRONTO_H = 3;
const SIN_RESPUESTA_MIN = 30;
const MAXIMO = 4;

export interface Nota {
  clave: string;
  nivel: Nivel;
  texto: string;
  operacionId: string | null;
  /** A quién se le puede preguntar con un toque. */
  preguntar?: 'area' | 'gerencia';
}

const juntar = (n: string[]) => new Intl.ListFormat('es', {type: 'conjunction'}).format([...new Set(n)]);
const cuantas = (n: number) => `${n} ${n === 1 ? 'tarea' : 'tareas'}`;

/** De lo más grave a lo más tranquilo. La pantalla Hoy ya muestra los avisos y los turnos; en la Torre, al Dueño se los cuenta ella. */
export async function vigilar(ctx: Ctx, dueno = ctx.actor.perfil === 'dueno'): Promise<Nota[]> {
  const {politicas} = await empresaDe(ctx);
  const luego = (horas: number) => new Date(ctx.ahora.getTime() + horas * HORA);
  const [abiertas, tentativas, trabadas, solas, [cerradas]] = await Promise.all([
    ctx.db.select({t: tareas, area: areas.nombre, operacionId: operaciones.id, titulo: operaciones.titulo, inicio: operaciones.inicio}).from(tareas)
      .innerJoin(areas, eq(areas.id, tareas.areaId)).innerJoin(operaciones, eq(operaciones.id, tareas.operacionId))
      .where(and(eq(tareas.empresaId, ctx.empresaId), notInArray(tareas.estado, ['verificada', 'cancelada', 'bloqueada']), lte(tareas.activaEn, ctx.ahora), lte(tareas.venceEn, luego(PRONTO_H))))
      .orderBy(asc(operaciones.inicio), asc(areas.orden)),
    ctx.db.select().from(operaciones)
      .where(and(eq(operaciones.empresaId, ctx.empresaId), eq(operaciones.estado, 'tentativa'), gt(operaciones.expiraEn, ctx.ahora), lte(operaciones.expiraEn, luego(24))))
      .orderBy(asc(operaciones.expiraEn)),
    dueno ? ctx.db.select({id: bloqueos.id, motivo: bloqueos.motivo, en: bloqueos.reportadoEn, atendido: bloqueos.atendidoEn, area: areas.nombre, operacionId: operaciones.id, titulo: operaciones.titulo, inicio: operaciones.inicio, t: tareas}).from(bloqueos)
      .innerJoin(tareas, eq(tareas.id, bloqueos.tareaId)).innerJoin(areas, eq(areas.id, tareas.areaId)).innerJoin(operaciones, eq(operaciones.id, tareas.operacionId))
      .where(and(eq(bloqueos.empresaId, ctx.empresaId), isNull(bloqueos.resueltoEn), eq(tareas.estado, 'bloqueada'), lte(bloqueos.reportadoEn, luego(-SIN_RESPUESTA_MIN / 60))))
      .orderBy(asc(operaciones.inicio)) : [],
    dueno ? areasSinTurno(ctx) : [],
    ctx.db.select({n: sql<number>`count(*)::int`}).from(tareas)
      .where(and(eq(tareas.empresaId, ctx.empresaId), eq(tareas.estado, 'verificada'), gt(tareas.cerradaEn, luego(-24)))),
  ]);

  const nivelDe = (x: {t: typeof tareas.$inferSelect; inicio: Date}) => nivelTarea(x.t, x.inicio, ctx.ahora, politicas.zonaCriticaHoras);
  const notas: Nota[] = [...new Set(abiertas.map((x) => x.operacionId))].map((id) => {
    const suyas = abiertas.filter((x) => x.operacionId === id);
    const tarde = suyas.filter((x) => x.t.venceEn < ctx.ahora);
    const hablan = tarde.length ? tarde : suyas;
    const plazo = new Date(Math.min(...hablan.map((x) => x.t.venceEn.getTime())));
    const quienes = juntar(hablan.map((x) => x.area));
    return {
      clave: `plazo:${id}`, operacionId: id, preguntar: 'area' as const, nivel: nivelOperacion(suyas.map(nivelDe)),
      texto: tarde.length
        ? `«${suyas[0].titulo}» tiene ${cuantas(tarde.length)} fuera de hora. Conviene hablar con ${quienes}.`
        : `A «${suyas[0].titulo}» le ${suyas.length === 1 ? 'falta' : 'faltan'} ${cuantas(suyas.length)} y el plazo termina ${faltan(plazo, ctx.ahora)}: ${quienes}.`,
    };
  });
  for (const b of trabadas) notas.push({clave: `aviso:${b.id}`, operacionId: b.operacionId, preguntar: 'gerencia', nivel: nivelDe(b), texto: `${b.atendido ? `Gerencia está viendo lo de ${b.area}` : `${b.area} espera respuesta de Gerencia desde ${faltan(b.en, ctx.ahora)}`}: ${b.motivo.toLowerCase()}, para «${b.titulo}».`});
  for (const o of tentativas) notas.push({clave: `lugar:${o.id}`, operacionId: o.id, nivel: 'amarillo', texto: `«${o.titulo}» pierde su lugar ${faltan(o.expiraEn!, ctx.ahora)} si no se confirma.`});
  if (solas.length) notas.push({clave: 'turnos', operacionId: null, nivel: 'amarillo', texto: `${juntar(solas.map((s) => s.nombre))} ${solas.length === 1 ? 'tiene' : 'tienen'} tareas activas y nadie en turno.`});
  notas.sort((a, b) => NIVELES.indexOf(b.nivel) - NIVELES.indexOf(a.nivel));

  // Lo bueno también se cuenta: la Torre acompaña, no solo señala.
  const bien: Nota[] = cerradas.n ? [{clave: 'hecho', operacionId: null, nivel: 'verde', texto: `El equipo cerró ${cuantas(cerradas.n)} en las últimas 24 horas.`}] : [];
  return [...notas.slice(0, MAXIMO - bien.length), ...bien];
}
