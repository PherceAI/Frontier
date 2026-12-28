import {and, eq, inArray, isNull} from 'drizzle-orm';
import {bloqueos, evidencias, operaciones, tareas, usuarioAreas, usuarios} from '../lib/db/schema.ts';
import {enumerar} from '../lib/cambios.ts';
import {cuando} from '../lib/fechas.ts';
import {avisar, directorio, saleEn, type Persona} from './avisos.ts';
import {registrar} from './bitacora.ts';
import {empresaDe, enTransaccion, ErrorNucleo, exigirPerfil, idActor, operacionDe, type Ctx, type Operacion} from './ctx.ts';
import {pasaAlRelevo, RELEVO_H} from './cumplimiento.ts';
import {esEncargo} from './reglas.ts';

// Lo que cada quien puede hacer con una tarea. Tomarla, decir cómo va, pedir ayuda o cerrarla son respuestas: apagan la insistencia.

const HORA = 3_600_000;
/** Plazo para corregir algo que se devolvió con la hora encima. */
const CORRECCION_H = 2;

export type Tarea = typeof tareas.$inferSelect;
const corto = (nombre: string) => nombre.split(' ')[0];
/** Para qué es: el evento. Una orden suelta ya lo dice en su título. */
const paraQue = (ops: Pick<Operacion, 'clase' | 'titulo'>[]) => { const e = ops.filter((o) => !esEncargo(o)); return e.length ? `Para ${enumerar(e.map((o) => `«${o.titulo}»`))}. ` : ''; };

export interface Prueba {
  cantidad?: number;
  /** Los puntos que la persona confirmó uno por uno. */
  puntos?: string[];
  nota?: string;
  foto?: {archivo: string; tipo: string; bytes: number};
}

async function tareaDe(tx: Ctx, id: string): Promise<Tarea> {
  const [t] = await tx.db.select().from(tareas).where(and(eq(tareas.empresaId, tx.empresaId), eq(tareas.id, id)));
  if (!t) throw new ErrorNucleo('Esa tarea no existe.');
  return t;
}

/** La tarea, si quien actúa puede trabajar en ella ahora mismo: es de su área o se la encargaron. */
export async function abierta(tx: Ctx, id: string, {adelantada = false} = {}) {
  const t = await tareaDe(tx, id);
  if (tx.actor.perfil === 'empleado' && t.tomadaPor !== tx.actor.id) {
    const [cubre] = await tx.db.select().from(usuarioAreas).where(and(eq(usuarioAreas.usuarioId, idActor(tx)), eq(usuarioAreas.areaId, t.areaId)));
    if (!cubre) throw new ErrorNucleo('Esta tarea es de otra área.');
  }
  if (t.estado === 'verificada') {
    const [quien] = await tx.db.select({nombre: usuarios.nombre}).from(usuarios).where(eq(usuarios.id, t.cerradaPor!));
    throw new ErrorNucleo(`Ya la cerró ${quien.nombre}.`);
  }
  if (t.estado === 'cancelada') throw new ErrorNucleo('Esta tarea ya no hace falta.');
  // Una prueba de sonido hecha tres días antes no prueba nada.
  if (!adelantada && tx.ahora < t.activaEn) throw new ErrorNucleo('Todavía no es hora de esta tarea.');
  return t;
}

/** De quién es ahora: quien dijo «yo voy», aunque se le esté preguntando a otra persona. */
export const quienResponde = (t: Pick<Tarea, 'tomadaPor' | 'tomadaEn' | 'sigueCon'>) => (t.tomadaEn ? t.tomadaPor : t.sigueCon);

export async function bloquear(tx: Ctx, tareaId: string, motivo: string, faltante: number | null, sinQuien: {espera: string} | null = null) {
  const [abierto] = await tx.db.update(bloqueos).set({motivo, faltante, sinQuien: sinQuien !== null})
    .where(and(eq(bloqueos.tareaId, tareaId), isNull(bloqueos.resueltoEn))).returning({id: bloqueos.id});
  if (!abierto) await tx.db.insert(bloqueos).values({empresaId: tx.empresaId, tareaId, motivo, faltante, sinQuien: sinQuien !== null, reportadoPor: sinQuien?.espera ?? idActor(tx), reportadoEn: tx.ahora});
}

export const resolver = (tx: Ctx, tareaId: string, solucion: string) =>
  tx.db.update(bloqueos).set({resueltoPor: tx.actor.id, resueltoEn: tx.ahora, solucion}).where(and(eq(bloqueos.tareaId, tareaId), isNull(bloqueos.resueltoEn)));

/** La persona dio señales de vida. Si la pregunta aún no le había sonado, ya no queda pendiente. */
const contesta = (tx: Ctx, t: Tarea) => ({respuestaEn: tx.ahora, preguntaEn: t.preguntaEn && t.preguntaEn > tx.ahora ? tx.ahora : t.preguntaEn});

/** «Yo voy»: desde aquí la tarea tiene nombre. Sus compañeros lo ven, a los demás ya no se les pregunta y a quien la tenía se le dice que ya no hace falta que vaya.
 *  `enMin`: «en un rato». Quien la pidió ve la hora, y a esa hora Torre pregunta si ya está. */
export async function tomar(ctx: Ctx, ids: string | string[], enMin: number | null = null): Promise<void> {
  await enTransaccion(ctx, async (tx) => {
    const yo = idActor(tx);
    const quien = await directorio(tx);
    const mias: Tarea[] = [];
    let motivo = '';
    for (const id of [ids].flat()) {
      const t = await abierta(tx, id);
      const [otra] = t.tomadaEn && t.tomadaPor !== yo ? quien.una(t.tomadaPor!) : [];
      const falta = t.estado === 'bloqueada' ? (await tx.db.select({sinQuien: bloqueos.sinQuien}).from(bloqueos).where(and(eq(bloqueos.tareaId, t.id), isNull(bloqueos.resueltoEn))))[0] : null;
      if (falta && !falta.sinQuien) motivo = 'Esta tarea está esperando ayuda de Gerencia.';
      else if (otra?.enTurno) motivo = `${otra.nombre} ya se encarga.`;
      else mias.push(t);
    }
    if (!mias.length) throw new ErrorNucleo(motivo);
    for (const t of mias) {
      // Lo que falta de quién vaya lo resuelve quien dice que va: no hay que esperar a que Gerencia decida.
      if (t.estado === 'bloqueada') await resolver(tx, t.id, `Va ${tx.actor.nombre}`);
      const prometeEn = enMin ? hastaElPlazo(tx, t, enMin) : null;
      await tx.db.update(tareas).set({
        estado: 'en_proceso', tomadaPor: yo, tomadaEn: tx.ahora, asignadaPor: t.tomadaPor === yo ? t.asignadaPor : null, sigueCon: null, noPueden: t.noPueden.filter((x) => x !== yo), prometeEn, ...contesta(tx, t),
      }).where(eq(tareas.id, t.id));
      await registrar(tx, {accion: 'tarea_tomada', operacionId: t.operacionId, tareaId: t.id, detalle: {titulo: t.titulo, en: prometeEn ?? undefined}});
      const antes = [...new Set([t.sigueCon, t.tomadaPor])].filter((x) => x !== null).flatMap(quien.una).filter((p) => p.enTurno);
      await avisar(tx, {clave: `releva:${t.id}:${tx.ahora.toISOString()}`, nivel: 1, operacionId: t.operacionId, a: antes, titulo: `${corto(tx.actor.nombre)} va por «${t.titulo}»`, texto: 'Ya no tienes que ir. Gracias.'});
    }
  });
}

/** La hora que alguien promete, sin pasarse del plazo. Si el plazo ya pasó, la que dijo. */
function hastaElPlazo(tx: Ctx, t: Tarea, enMin: number): Date {
  if (!Number.isInteger(enMin) || enMin < 1 || enMin > 24 * 60) throw new ErrorNucleo('Di en cuántos minutos.');
  const hora = new Date(tx.ahora.getTime() + enMin * 60_000);
  return t.venceEn > tx.ahora && hora > t.venceEn ? t.venceEn : hora;
}

/** «Todavía voy»: contesta a la Torre sin dejar de trabajar. */
export async function responder(ctx: Ctx, id: string): Promise<void> {
  await enTransaccion(ctx, async (tx) => {
    const t = await abierta(tx, id);
    if (t.tomadaPor !== idActor(tx) || !t.tomadaEn) throw new ErrorNucleo('Primero toca «Yo voy».');
    await tx.db.update(tareas).set({...contesta(tx, t)}).where(eq(tareas.id, id));
    await registrar(tx, {accion: 'tarea_sigue', operacionId: t.operacionId, tareaId: id, detalle: {titulo: t.titulo}});
  });
}

/** Gerencia le encarga una o varias a una persona, de esa área o de otra si hace falta una mano. La persona tiene que confirmar. */
export async function asignar(ctx: Ctx, ids: string | string[], usuarioId: string): Promise<string> {
  exigirPerfil(ctx, 'gerencia', 'dueno');
  return enTransaccion(ctx, async (tx) => {
    const [p] = (await directorio(tx)).una(usuarioId);
    if (!p || p.perfil !== 'empleado') throw new ErrorNucleo('Esa persona no está en el equipo.');
    const dadas: Tarea[] = [];
    for (const id of [ids].flat()) {
      const t = await abierta(tx, id, {adelantada: true});
      if (t.tomadaPor === p.id && t.tomadaEn) continue;
      if (t.estado === 'bloqueada') await contestar(tx, t, `Se encarga ${p.nombre}`, [p.id]);
      // Hasta que esta persona diga que va, sigue siendo de quien la tenía. Si es la misma que dijo «no puedo», se le vuelve a preguntar.
      const tenia = quienResponde(t);
      const cambia = {sigueCon: tenia === p.id ? null : tenia, noPueden: t.noPueden.filter((x) => x !== p.id)};
      await tx.db.update(tareas).set(cambia).where(eq(tareas.id, t.id));
      dadas.push({...t, ...cambia});
    }
    if (!dadas.length) throw new ErrorNucleo(`${p.nombre} ya se encarga.`);
    await dar(tx, dadas, p);
    return p.nombre;
  });
}

/** Pone varias tareas en manos de una persona y se lo dice. Lo usan Gerencia al encargar y la Torre cuando el piloto está encendido. */
export async function dar(tx: Ctx, dadas: Tarea[], p: Persona, dice?: {titulo: string; texto: string}): Promise<void> {
  const {zonaHoraria} = await empresaDe(tx);
  for (const t of dadas) {
    await tx.db.update(tareas).set({
      estado: t.estado === 'reconfirmar' ? 'reconfirmar' : 'pendiente', tomadaPor: p.id, tomadaEn: null, asignadaPor: tx.actor.id, prometeEn: null,
      preguntaEn: tx.ahora >= t.activaEn ? saleEn(tx.ahora, zonaHoraria, 1, p.enTurno) : null, respuestaEn: null,
    }).where(eq(tareas.id, t.id));
    await registrar(tx, {accion: 'tarea_asignada', operacionId: t.operacionId, tareaId: t.id, detalle: {titulo: t.titulo, a: p.nombre}});
  }
  const ids = [...new Set(dadas.map((t) => t.operacionId))];
  const ops = await Promise.all(ids.map((id) => operacionDe(tx, id)));
  await avisar(tx, {
    clave: `asigna:${dadas[0].id}:${tx.ahora.toISOString()}`, nivel: 1, operacionId: ids.length === 1 ? ids[0] : undefined, tareaIds: dadas.map((t) => t.id), a: [p],
    ...dice ?? {titulo: `${corto(tx.actor.nombre)} te encargó ${dadas.length === 1 ? `«${dadas[0].titulo}»` : `${dadas.length} tareas`}`,
    texto: `${dadas.length === 1 ? '' : `${enumerar(dadas.map((t) => t.titulo))}. `}${paraQue(ops)}Es para ${cuando(new Date(Math.min(...dadas.map((t) => t.venceEn.getTime()))), tx.ahora, zonaHoraria)}. Toca «Yo voy» para confirmar.`},
  });
}

/** Una orden suelta termina con su única tarea. Si lleva foto, cuando alguien la aprueba. */
async function cerrarOrden(tx: Ctx, t: Tarea, hizo: string | null): Promise<void> {
  const op = await operacionDe(tx, t.operacionId);
  if (!esEncargo(op)) return;
  await tx.db.update(operaciones).set({estado: 'cerrada'}).where(eq(operaciones.id, op.id));
  if (!hizo || op.origen?.startsWith('rutina:')) return;
  await avisar(tx, {clave: `cumplida:${op.id}:${tx.ahora.toISOString()}`, nivel: 1, operacionId: op.id, a: (await directorio(tx)).una(op.creadoPor), titulo: `Listo: «${op.titulo}»`, texto: `${hizo} ya lo terminó. ¿Llegó bien?`});
}

/** Cierra con la prueba que pide la tarea. Si el conteo no alcanza, no cierra: avisa cuánto falta. */
export async function cerrar(ctx: Ctx, id: string, p: Prueba): Promise<{estado: 'verificada' | 'bloqueada'; faltante: number}> {
  return enTransaccion(ctx, async (tx) => {
    const t = await abierta(tx, id);
    const rastro = {operacionId: t.operacionId, tareaId: id};
    const cantidad = t.evidencia === 'numero' ? p.cantidad : undefined;
    if (t.evidencia === 'numero') {
      if (cantidad === undefined || !Number.isInteger(cantidad) || cantidad < 0) throw new ErrorNucleo(`Escribe cuántos ${t.unidad} hay.`);
      const faltante = t.cantidadRequerida! - cantidad;
      if (faltante > 0) {
        await tx.db.update(tareas).set({estado: 'bloqueada', cantidadContada: cantidad, ...contesta(tx, t)}).where(eq(tareas.id, id));
        await bloquear(tx, id, `Faltan ${faltante} ${t.unidad}`, faltante);
        await registrar(tx, {accion: 'tarea_bloqueada', ...rastro, detalle: {titulo: t.titulo, contado: cantidad, requerido: t.cantidadRequerida, faltante}});
        return {estado: 'bloqueada' as const, faltante};
      }
    }
    if (t.puntos.some((x) => !p.puntos?.includes(x))) throw new ErrorNucleo('Confirma cada punto antes de cerrar.');
    if (t.evidencia === 'foto') {
      if (!p.foto) throw new ErrorNucleo('Esta tarea necesita una foto.');
      await tx.db.insert(evidencias).values({empresaId: tx.empresaId, tareaId: id, ...p.foto, subidaPor: idActor(tx), subidaEn: tx.ahora});
    }
    await resolver(tx, id, 'Resuelto por el área');
    // Una foto que nadie mira no prueba nada: la ve alguien distinto de quien la tomó.
    const porRevisar = t.evidencia === 'foto' && tx.actor.perfil === 'empleado';
    await tx.db.update(tareas).set({
      estado: 'verificada', cerradaPor: idActor(tx), cerradaEn: tx.ahora, cantidadContada: cantidad ?? null, nota: p.nota?.trim() || t.nota, cambio: null, relevo: null, sigueCon: null, prometeEn: null, ...contesta(tx, t),
      porRevisar, revisadaPor: null, revisadaEn: null,
    }).where(eq(tareas.id, id));
    if (!porRevisar) await cerrarOrden(tx, t, tx.actor.nombre);
    await registrar(tx, {accion: 'tarea_verificada', ...rastro, detalle: {titulo: t.titulo, contado: cantidad, foto: p.foto?.archivo, puntos: t.puntos.length || undefined}});
    if (porRevisar) {
      await avisar(tx, {
        clave: `foto:${id}:${tx.ahora.toISOString()}`, nivel: 1, operacionId: t.operacionId, a: (await directorio(tx)).jefes('gerencia'),
        titulo: `Mira la foto de «${t.titulo}»`, texto: `${tx.actor.nombre} la acaba de terminar. Apruébala o pide que la corrija.`,
      });
    }
    return {estado: 'verificada' as const, faltante: 0};
  });
}

/** «No hay o está dañado»: Gerencia lo ve de inmediato. */
export async function reportar(ctx: Ctx, id: string, motivo: string): Promise<void> {
  await enTransaccion(ctx, async (tx) => {
    const t = await abierta(tx, id);
    if (!motivo.trim()) throw new ErrorNucleo('Cuéntanos qué pasa para poder ayudarte.');
    await tx.db.update(tareas).set({estado: 'bloqueada', sigueCon: null, prometeEn: null, ...contesta(tx, t)}).where(eq(tareas.id, id));
    await bloquear(tx, id, motivo.trim(), null);
    await registrar(tx, {accion: 'tarea_bloqueada', operacionId: t.operacionId, tareaId: id, detalle: {titulo: t.titulo, motivo: motivo.trim()}});
  });
}

/** Cierra el pedido de ayuda y se lo cuenta a quien lo hizo y a quien esté ahora en el área. */
async function contestar(tx: Ctx, t: Tarea, solucion: string, menos: string[] = []): Promise<Persona | null> {
  const [b] = await resolver(tx, t.id, solucion).returning();
  const quien = await directorio(tx);
  const a = new Map([...quien.una(b.reportadoPor), ...quien.area(t.areaId)].filter((p) => !menos.includes(p.id)).map((p): [string, Persona] => [p.id, p]));
  await registrar(tx, {accion: 'tarea_destrabada', operacionId: t.operacionId, tareaId: t.id, detalle: {titulo: t.titulo, solucion}});
  await avisar(tx, {
    clave: `respuesta:${b.id}`, nivel: 1, operacionId: t.operacionId, tareaIds: [t.id], titulo: `${corto(tx.actor.nombre)} respondió`, texto: `${solucion} (${t.titulo})`, a: [...a.values()],
  });
  const [pidio] = quien.una(b.reportadoPor);
  // Quien la pidió desde otra área espera la respuesta, pero no la hace.
  return pidio?.perfil === 'empleado' && !b.sinQuien && (pidio.enTurno || !quien.cubierta(t.areaId)) ? pidio : null;
}

/** Desde cuándo se espera que el área conteste a algo que se le escribe ahora. */
const llega = async (tx: Ctx, areaId: string) => saleEn(tx.ahora, (await empresaDe(tx)).zonaHoraria, 1, (await directorio(tx)).cubierta(areaId));

/** Gerencia responde. La tarea vuelve a quien pidió ayuda, con la solución escrita, para que confirme. Si ya salió, vuelve al área. */
export async function destrabar(ctx: Ctx, id: string, solucion: string): Promise<void> {
  exigirPerfil(ctx, 'gerencia', 'dueno');
  await enTransaccion(ctx, async (tx) => {
    const t = await abierta(tx, id);
    if (t.estado !== 'bloqueada') throw new ErrorNucleo('Esta tarea ya no está bloqueada.');
    if (!solucion.trim()) throw new ErrorNucleo('Escribe cómo se resuelve.');
    const sigue = await contestar(tx, t, solucion.trim());
    await tx.db.update(tareas).set({estado: 'pendiente', tomadaPor: sigue?.id ?? null, tomadaEn: null, asignadaPor: sigue && idActor(tx), preguntaEn: await llega(tx, t.areaId), respuestaEn: null, nota: solucion.trim(), noPueden: []}).where(eq(tareas.id, id));
  });
}

/** «Lo estoy viendo»: todavía no hay solución, pero quien pidió ayuda sabe que lo leyeron. */
export async function atender(ctx: Ctx, id: string): Promise<void> {
  exigirPerfil(ctx, 'gerencia', 'dueno');
  await enTransaccion(ctx, async (tx) => {
    const t = await abierta(tx, id);
    const [b] = await tx.db.update(bloqueos).set({atendidoPor: idActor(tx), atendidoEn: tx.ahora})
      .where(and(eq(bloqueos.tareaId, id), isNull(bloqueos.resueltoEn), isNull(bloqueos.atendidoEn))).returning();
    if (!b) throw new ErrorNucleo('Alguien ya lo está viendo.');
    await registrar(tx, {accion: 'ayuda_atendida', operacionId: t.operacionId, tareaId: id, detalle: {titulo: t.titulo, motivo: b.motivo}});
    await avisar(tx, {
      clave: `atendido:${b.id}`, nivel: 1, operacionId: t.operacionId, tareaIds: [id], a: (await directorio(tx)).una(b.reportadoPor),
      titulo: `${corto(tx.actor.nombre)} lo está viendo`, texto: `${b.motivo} (${t.titulo}). Te responde en cuanto lo tenga.`,
    });
  });
}

/** La foto está bien. Quien la mira queda registrado junto a quien la tomó. */
export async function aprobar(ctx: Ctx, id: string): Promise<void> {
  exigirPerfil(ctx, 'gerencia', 'dueno');
  await enTransaccion(ctx, async (tx) => {
    const t = await tareaDe(tx, id);
    if (!t.porRevisar) throw new ErrorNucleo('Esta foto ya se revisó.');
    await tx.db.update(tareas).set({porRevisar: false, revisadaPor: idActor(tx), revisadaEn: tx.ahora}).where(eq(tareas.id, id));
    await cerrarOrden(tx, t, null);
    await registrar(tx, {accion: 'tarea_revisada', operacionId: t.operacionId, tareaId: id, detalle: {titulo: t.titulo}});
  });
}

/** Algo no quedó bien: vuelve a quien la hizo, con lo que falta por escrito. La prueba anterior se conserva. */
export async function devolver(ctx: Ctx, id: string, motivo: string): Promise<void> {
  exigirPerfil(ctx, 'gerencia', 'dueno');
  await enTransaccion(ctx, async (tx) => {
    const t = await tareaDe(tx, id);
    if (t.estado !== 'verificada') throw new ErrorNucleo('Esta tarea sigue abierta.');
    if (!motivo.trim()) throw new ErrorNucleo('Escribe qué falta.');
    const op = await operacionDe(tx, t.operacionId);
    if (op.estado === 'cancelada' || (op.estado === 'cerrada' && !esEncargo(op))) throw new ErrorNucleo('Este expediente ya está cerrado.');
    if (op.estado === 'cerrada') await tx.db.update(operaciones).set({estado: 'confirmada'}).where(eq(operaciones.id, op.id));
    const {zonaHoraria} = await empresaDe(tx);
    const quien = await directorio(tx);
    // Si quien la hizo ya salió, la corrige quien esté ahora en el área. Si no hay nadie, le queda a la misma persona.
    const [hizo] = quien.una(t.cerradaPor!);
    const suya = hizo?.perfil === 'empleado' && (hizo.enTurno || !quien.cubierta(t.areaId)) ? hizo : null;
    const a = suya ? [suya] : quien.area(t.areaId);
    const preguntaEn = saleEn(tx.ahora, zonaHoraria, 1, a.some((p) => p.enTurno));
    const plazo = new Date(preguntaEn.getTime() + CORRECCION_H * HORA);
    const tope = op.inicio > tx.ahora && plazo > op.inicio ? op.inicio : plazo;
    await tx.db.update(tareas).set({
      estado: 'reconfirmar', tomadaPor: suya?.id ?? null, tomadaEn: null, asignadaPor: suya ? idActor(tx) : null, cerradaPor: null, cerradaEn: null, porRevisar: false, revisadaPor: null, revisadaEn: null, sigueCon: null, noPueden: [], prometeEn: null, recibidaEn: null,
      nota: motivo.trim(), cambio: null, venceEn: t.venceEn > tope ? t.venceEn : tope, preguntaEn, respuestaEn: null,
    }).where(eq(tareas.id, id));
    await registrar(tx, {accion: 'tarea_devuelta', operacionId: t.operacionId, tareaId: id, detalle: {titulo: t.titulo, motivo: motivo.trim()}});
    await avisar(tx, {clave: `corrige:${id}:${tx.ahora.toISOString()}`, nivel: 1, operacionId: t.operacionId, tareaIds: [id], a, titulo: `Falta un detalle en «${t.titulo}»`, texto: `${corto(tx.actor.nombre)}: ${motivo.trim()}`});
  });
}

/** Quien sale de turno deja al área lo que vence antes de que vuelva. Lo demás lo sigue mañana. */
export async function dejarAlRelevo(tx: Ctx, persona: {id: string; nombre: string}, nota: string | null, horas = RELEVO_H): Promise<void> {
  const suyas = (await tx.db.select({t: tareas, op: operaciones}).from(tareas).innerJoin(operaciones, eq(operaciones.id, tareas.operacionId))
    .where(and(eq(tareas.empresaId, tx.empresaId), eq(tareas.tomadaPor, persona.id), inArray(tareas.estado, ['pendiente', 'en_proceso', 'reconfirmar']))))
    .filter((x) => pasaAlRelevo(x.t, tx.ahora, horas));
  // Lo que ya le estaban preguntando a otra persona deja de ser suyo: se va.
  await tx.db.update(tareas).set({sigueCon: null}).where(and(eq(tareas.empresaId, tx.empresaId), eq(tareas.sigueCon, persona.id)));
  if (!suyas.length) return;
  const quien = await directorio(tx);
  const {zonaHoraria} = await empresaDe(tx);
  for (const {t} of suyas) {
    await tx.db.update(tareas).set({
      estado: t.estado === 'reconfirmar' ? 'reconfirmar' : 'pendiente', tomadaPor: null, tomadaEn: null, asignadaPor: null, prometeEn: null, preguntaEn: t.activaEn <= tx.ahora ? tx.ahora : null, respuestaEn: null,
      relevo: nota ? `${corto(persona.nombre)}: ${nota}` : t.relevo,
    }).where(eq(tareas.id, t.id));
    await registrar(tx, {accion: 'tarea_relevo', operacionId: t.operacionId, tareaId: t.id, detalle: {titulo: t.titulo, nota}});
  }
  // A quien está en el área. Si no queda nadie, a Gerencia: todavía puede mover a alguien antes de que venza.
  for (const llave of new Set(suyas.map((x) => `${x.t.operacionId}:${x.t.areaId}`))) {
    const g = suyas.filter((x) => `${x.t.operacionId}:${x.t.areaId}` === llave);
    const siguen = quien.area(g[0].t.areaId).filter((p) => p.enTurno && p.id !== persona.id);
    // Una orden suelta no se le deja al aire a toda el área: Torre le pregunta a una persona (ver pasar.ts).
    if (esEncargo(g[0].op) && siguen.length) continue;
    const que = g.length === 1 ? `«${g[0].t.titulo}»` : `${g.length} tareas`;
    const vence = new Date(Math.min(...g.map((x) => x.t.venceEn.getTime())));
    await avisar(tx, {
      clave: `relevo:${persona.id}:${llave}:${tx.ahora.toISOString()}`, nivel: siguen.length ? 1 : 2, operacionId: g[0].t.operacionId, tareaIds: g.map((x) => x.t.id), a: siguen.length ? siguen : quien.jefes('gerencia'),
      titulo: siguen.length ? `${corto(persona.nombre)} te deja ${que}` : `${corto(persona.nombre)} salió y nadie sigue ${que}`,
      texto: `${nota ? `${nota}. ` : ''}${enumerar(g.map((x) => x.t.titulo))}${esEncargo(g[0].op) ? '' : `, para «${g[0].op.titulo}»`}, hasta ${cuando(vence, tx.ahora, zonaHoraria)}.`,
    });
  }
}
