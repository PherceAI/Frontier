import {and, asc, eq, gt, inArray, isNull, lte, notInArray} from 'drizzle-orm';
import {areas, avisos, bloqueos, empresas, excepciones, operaciones, tareas, turnos, usuarios} from '../lib/db/schema.ts';
import {enumerar} from '../lib/cambios.ts';
import {cuando, faltan, fechaLocal, horaLocal} from '../lib/fechas.ts';
import {avisar, directorio, enSilencio} from './avisos.ts';
import {registrar} from './bitacora.ts';
import {comoTorre, empresaDe, enTransaccion, ErrorNucleo, exigirPerfil, type Ctx} from './ctx.ts';
import {liberarVencidas} from './reservas.ts';
import {nivelTarea} from './semaforo.ts';

// El vigilante: cada vuelta mira la operación completa y avisa a quien corresponde. Repetirla no repite avisos.
// Nivel 1, aliado: al área. Nivel 2, operativo: a Gerencia. Nivel 3, crítico: a Gerencia y al Dueño.

const HORA = 3_600_000;
/** Un turno que nadie cerró no puede contar como alguien presente. */
const TURNO_MAXIMO_H = 16;
/** Antes de esta hora es normal que todavía no haya nadie en turno. */
const HORA_DE_TURNOS = '09:00';
const LUGAR_POR_PERDER_H = 6;
/** Si a alguien se le acaba de escribir por un evento, el recordatorio espera. */
const RESPIRO_MIN = 30;

const cosas = (t: {titulo: string}[]) => enumerar(t.map((x) => x.titulo));
const cuantas = (n: number) => `${n} ${n === 1 ? 'tarea' : 'tareas'}`;
const quedan = (d: Date, ahora: Date) => faltan(d, ahora).replace(/^en /, '');

/** Tareas que ya se pueden hacer y siguen abiertas, con su aviso de ayuda si lo hay. */
const abiertas = (tx: Ctx) => tx.db.select({t: tareas, area: areas.nombre, clave: areas.clave, op: operaciones, b: bloqueos, por: usuarios.nombre}).from(tareas)
  .innerJoin(areas, eq(areas.id, tareas.areaId)).innerJoin(operaciones, eq(operaciones.id, tareas.operacionId))
  .leftJoin(bloqueos, and(eq(bloqueos.tareaId, tareas.id), isNull(bloqueos.resueltoEn))).leftJoin(usuarios, eq(usuarios.id, bloqueos.reportadoPor))
  .where(and(eq(tareas.empresaId, tx.empresaId), notInArray(tareas.estado, ['verificada', 'cancelada']), lte(tareas.activaEn, tx.ahora), inArray(operaciones.estado, ['confirmada', 'en_ejecucion', 'por_liquidar'])))
  .orderBy(asc(operaciones.inicio), asc(areas.orden), asc(tareas.venceEn), asc(tareas.titulo));

type Abierta = Awaited<ReturnType<typeof abiertas>>[number];

function agrupar(filas: Abierta[], llave: (x: Abierta) => string): Abierta[][] {
  const m = new Map<string, Abierta[]>();
  for (const x of filas) m.set(llave(x), [...(m.get(llave(x)) ?? []), x]);
  return [...m.values()];
}

/** El evento empieza y termina solo: nadie tiene que acordarse de cambiarle el estado. */
async function avanzar(tx: Ctx) {
  const pasar = async (de: 'confirmada' | 'en_ejecucion', a: 'en_ejecucion' | 'por_liquidar', hora: typeof operaciones.inicio | typeof operaciones.fin, accion: string) => {
    const movidas = await tx.db.update(operaciones).set({estado: a}).where(and(eq(operaciones.empresaId, tx.empresaId), eq(operaciones.estado, de), lte(hora, tx.ahora))).returning({id: operaciones.id});
    for (const o of movidas) await registrar(tx, {accion, operacionId: o.id});
  };
  await pasar('confirmada', 'en_ejecucion', operaciones.inicio, 'operacion_empezo');
  await pasar('en_ejecucion', 'por_liquidar', operaciones.fin, 'operacion_termino');
}

async function cerrarTurnosOlvidados(tx: Ctx) {
  const limite = new Date(tx.ahora.getTime() - TURNO_MAXIMO_H * HORA);
  const olvidados = await tx.db.update(turnos).set({fin: tx.ahora}).where(and(eq(turnos.empresaId, tx.empresaId), isNull(turnos.fin), lte(turnos.inicio, limite))).returning({id: turnos.usuarioId});
  for (const o of olvidados) await registrar(tx, {accion: 'turno_olvidado', detalle: {usuarioId: o.id}});
}

export async function revisar(ctx: Ctx): Promise<void> {
  await enTransaccion(comoTorre(ctx), async (tx) => {
    const {ahora} = tx;
    await liberarVencidas(tx);
    await avanzar(tx);
    await cerrarTurnosOlvidados(tx);
    const {politicas, zonaHoraria: zona} = await empresaDe(tx);
    const quien = await directorio(tx);
    const todas = await abiertas(tx);
    const roja = (x: Abierta) => nivelTarea(x.t, x.op.inicio, ahora, politicas.zonaCriticaHoras) === 'rojo';
    const para = (critico: boolean) => (critico ? quien.jefes('gerencia', 'dueno') : quien.jefes('gerencia'));
    const empieza = (op: Abierta['op']) => (op.inicio > ahora ? `Empieza ${faltan(op.inicio, ahora)}` : op.fin > ahora ? 'Está en curso' : 'Ya terminó');

    // Alguien pidió ayuda.
    for (const x of todas.filter((x) => x.b)) {
      const nivel = roja(x) ? 3 : 2;
      await avisar(tx, {
        clave: `ayuda:${x.b!.id}:${nivel}`, nivel, operacionId: x.op.id, tareaIds: [x.t.id], a: para(nivel === 3),
        titulo: `${x.area}: ${x.b!.motivo.toLowerCase()}`, texto: `${x.por} espera respuesta para «${x.op.titulo}». ${empieza(x.op)}.`,
      });
    }

    const libres = todas.filter((x) => !x.b);
    const porArea = (x: Abierta) => `${x.op.id}:${x.t.areaId}`;
    // Se pasó la hora.
    for (const g of agrupar(libres.filter((x) => x.t.venceEn < ahora), porArea)) {
      const nivel = g.some(roja) ? 3 : 2;
      const [x] = g;
      await avisar(tx, {
        clave: `vencida:${porArea(x)}:${g.at(-1)!.t.venceEn.toISOString()}:${nivel}`, nivel, operacionId: x.op.id, tareaIds: g.map((y) => y.t.id), a: para(nivel === 3),
        titulo: `${x.area} no ha confirmado ${cuantas(g.length)}`, texto: `${cosas(g.map((y) => y.t))}, para «${x.op.titulo}». ${empieza(x.op)}.`,
      });
    }

    // Todavía hay tiempo: un aviso al activarse y otro cuando queda un tercio del plazo.
    const vigentes = libres.filter((x) => x.t.venceEn >= ahora);
    const recientes = await tx.db.select({op: avisos.operacionId, a: avisos.usuarioId}).from(avisos).where(and(eq(avisos.empresaId, tx.empresaId), eq(avisos.nivel, 1), gt(avisos.creadoEn, new Date(ahora.getTime() - RESPIRO_MIN * 60_000))));
    const recien = (x: Abierta) => quien.area(x.t.areaId).some((p) => recientes.some((r) => r.op === x.op.id && r.a === p.id));
    const ultimoTercio = (x: Abierta) => ahora.getTime() >= x.t.venceEn.getTime() - (x.t.venceEn.getTime() - x.t.activaEn.getTime()) / 3;
    for (const g of agrupar(vigentes.filter((x) => !ultimoTercio(x) && x.t.estado !== 'reconfirmar'), (x) => `${porArea(x)}:${x.t.activaEn.toISOString()}`)) {
      const [x] = g;
      await avisar(tx, {
        clave: `activa:${porArea(x)}:${x.t.activaEn.toISOString()}`, nivel: 1, operacionId: x.op.id, tareaIds: g.map((y) => y.t.id), a: quien.area(x.t.areaId),
        titulo: `${g.length === 1 ? x.t.titulo : `${cuantas(g.length)} para ${x.area}`}`, texto: `${g.length === 1 ? '' : `${cosas(g.map((y) => y.t))}. `}Para «${x.op.titulo}», hasta ${cuando(x.t.venceEn, ahora, zona)}.`,
      });
    }
    for (const g of agrupar(vigentes.filter(ultimoTercio), (x) => `${porArea(x)}:${x.t.venceEn.toISOString()}`)) {
      const [x] = g;
      if (recien(x)) continue;
      await avisar(tx, {
        clave: `tercio:${porArea(x)}:${x.t.venceEn.toISOString()}`, nivel: 1, operacionId: x.op.id, tareaIds: g.map((y) => y.t.id), a: quien.area(x.t.areaId),
        titulo: `Quedan ${quedan(x.t.venceEn, ahora)}`, texto: `${cosas(g.map((y) => y.t))}, para «${x.op.titulo}». Si algo te frena, avisa y te ayudamos.`,
      });
    }

    // Trabajo activo y nadie presente. Una vez al día, en horario de trabajo.
    const solas = libres.filter((x) => !quien.cubierta(x.t.areaId));
    if (solas.length && !enSilencio(ahora, zona) && horaLocal(ahora, zona) >= HORA_DE_TURNOS) {
      await avisar(tx, {
        clave: `sinturno:${tx.empresaId}:${fechaLocal(ahora, zona)}`, nivel: 2, tareaIds: solas.map((x) => x.t.id), a: quien.jefes('gerencia'),
        titulo: 'Hay áreas sin nadie en turno', texto: `${enumerar([...new Set(solas.map((x) => x.area))], 6)}: ${cuantas(solas.length)} sin quien las haga.`,
      });
    }

    // Una reserva está por perder su lugar.
    const porPerder = await tx.db.select({op: operaciones, pendiente: excepciones.id}).from(operaciones).leftJoin(excepciones, and(eq(excepciones.operacionId, operaciones.id), eq(excepciones.estado, 'pendiente')))
      .where(and(eq(operaciones.empresaId, tx.empresaId), eq(operaciones.estado, 'tentativa'), gt(operaciones.expiraEn, ahora), lte(operaciones.expiraEn, new Date(ahora.getTime() + LUGAR_POR_PERDER_H * HORA))));
    for (const {op, pendiente} of porPerder) {
      await avisar(tx, {
        clave: `lugar:${op.id}:${op.expiraEn!.toISOString()}`, nivel: 2, operacionId: op.id, a: quien.jefes(...new Set(['gerencia' as const, ...(pendiente ? politicas.aprobadores : [])])),
        titulo: `«${op.titulo}» pierde su lugar ${faltan(op.expiraEn!, ahora)}`, texto: pendiente ? 'La excepción sigue sin respuesta.' : 'Falta el anticipo o una excepción.',
      });
    }
    await tx.db.update(empresas).set({revisadaEn: ahora}).where(eq(empresas.id, tx.empresaId));
  });
}

/** Un toque desde la Torre: pregunta al área por lo pendiente, o a Gerencia por los avisos sin respuesta. Máximo uno por hora. */
export async function recordar(ctx: Ctx, operacionId: string, a: 'area' | 'gerencia', soloArea?: string): Promise<string[]> {
  exigirPerfil(ctx, 'gerencia', 'dueno');
  return enTransaccion(ctx, async (tx) => {
    const suyas = (await abiertas(tx)).filter((x) => x.op.id === operacionId && Boolean(x.b) === (a === 'gerencia') && (!soloArea || x.clave === soloArea));
    if (!suyas.length) throw new ErrorNucleo('Ya no hay nada pendiente ahí.');
    const quien = await directorio(tx);
    if (a === 'area' && !suyas.some((x) => quien.area(x.t.areaId).length)) throw new ErrorNucleo(`${suyas[0].area} no tiene a nadie asignado. Agrégalo en Equipo.`);
    const hora = tx.ahora.toISOString().slice(0, 13);
    const de = tx.actor.nombre.split(' ')[0];
    const nombres: string[] = [];
    if (a === 'gerencia') {
      nombres.push(...await avisar(tx, {
        clave: `recuerda:${operacionId}:gerencia:${hora}`, nivel: 2, operacionId, tareaIds: suyas.map((x) => x.t.id), a: quien.jefes('gerencia'),
        titulo: `${de} pregunta por ${enumerar([...new Set(suyas.map((x) => x.area))])}`, texto: `${enumerar(suyas.map((x) => x.b!.motivo))}, para «${suyas[0].op.titulo}».`,
      }));
    } else {
      for (const g of agrupar(suyas, (x) => x.t.areaId)) {
        nombres.push(...await avisar(tx, {
          clave: `recuerda:${operacionId}:${g[0].t.areaId}:${hora}`, nivel: 1, operacionId, tareaIds: g.map((x) => x.t.id), a: quien.area(g[0].t.areaId),
          titulo: `${de} te pregunta cómo vas`, texto: `${cosas(g.map((x) => x.t))}, para «${g[0].op.titulo}». Si algo te frena, avisa y te ayudamos.`,
        }));
      }
    }
    if (!nombres.length) throw new ErrorNucleo('Ya se les avisó hace poco. Dales un momento.');
    return [...new Set(nombres)];
  });
}
