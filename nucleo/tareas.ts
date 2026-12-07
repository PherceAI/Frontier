import {and, eq, isNull} from 'drizzle-orm';
import {bloqueos, evidencias, tareas, usuarioAreas, usuarios} from '../lib/db/schema.ts';
import {avisar, directorio} from './avisos.ts';
import {registrar} from './bitacora.ts';
import {enTransaccion, ErrorNucleo, exigirPerfil, idActor, type Ctx} from './ctx.ts';

export interface Prueba {
  cantidad?: number;
  nota?: string;
  foto?: {archivo: string; tipo: string; bytes: number};
}

/** La tarea, si quien actúa puede trabajar en ella ahora mismo. */
async function abierta(tx: Ctx, id: string) {
  const [t] = await tx.db.select().from(tareas).where(and(eq(tareas.empresaId, tx.empresaId), eq(tareas.id, id)));
  if (!t) throw new ErrorNucleo('Esa tarea no existe.');
  if (tx.actor.perfil === 'empleado') {
    const [cubre] = await tx.db.select().from(usuarioAreas).where(and(eq(usuarioAreas.usuarioId, idActor(tx)), eq(usuarioAreas.areaId, t.areaId)));
    if (!cubre) throw new ErrorNucleo('Esta tarea es de otra área.');
  }
  if (t.estado === 'verificada') {
    const [quien] = await tx.db.select({nombre: usuarios.nombre}).from(usuarios).where(eq(usuarios.id, t.cerradaPor!));
    throw new ErrorNucleo(`Ya la cerró ${quien.nombre}.`);
  }
  if (t.estado === 'cancelada') throw new ErrorNucleo('Esta tarea ya no hace falta.');
  // Una prueba de sonido hecha tres días antes no prueba nada.
  if (tx.ahora < t.activaEn) throw new ErrorNucleo('Todavía no es hora de esta tarea.');
  return t;
}

async function bloquear(tx: Ctx, tareaId: string, motivo: string, faltante: number | null) {
  const [abierto] = await tx.db.update(bloqueos).set({motivo, faltante})
    .where(and(eq(bloqueos.tareaId, tareaId), isNull(bloqueos.resueltoEn))).returning({id: bloqueos.id});
  if (!abierto) await tx.db.insert(bloqueos).values({empresaId: tx.empresaId, tareaId, motivo, faltante, reportadoPor: idActor(tx), reportadoEn: tx.ahora});
}

const resolver = (tx: Ctx, tareaId: string, solucion: string) =>
  tx.db.update(bloqueos).set({resueltoPor: idActor(tx), resueltoEn: tx.ahora, solucion}).where(and(eq(bloqueos.tareaId, tareaId), isNull(bloqueos.resueltoEn)));

/** «Estoy en eso»: los compañeros del área ven que alguien ya la tiene. */
export async function tomar(ctx: Ctx, id: string): Promise<void> {
  await enTransaccion(ctx, async (tx) => {
    const t = await abierta(tx, id);
    if (t.estado === 'bloqueada') throw new ErrorNucleo('Esta tarea está esperando ayuda de Gerencia.');
    await tx.db.update(tareas).set({estado: 'en_proceso', tomadaPor: idActor(tx)}).where(eq(tareas.id, id));
    await registrar(tx, {accion: 'tarea_tomada', operacionId: t.operacionId, tareaId: id, detalle: {titulo: t.titulo}});
  });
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
        await tx.db.update(tareas).set({estado: 'bloqueada', cantidadContada: cantidad}).where(eq(tareas.id, id));
        await bloquear(tx, id, `Faltan ${faltante} ${t.unidad}`, faltante);
        await registrar(tx, {accion: 'tarea_bloqueada', ...rastro, detalle: {titulo: t.titulo, contado: cantidad, requerido: t.cantidadRequerida, faltante}});
        return {estado: 'bloqueada' as const, faltante};
      }
    }
    if (t.evidencia === 'foto') {
      if (!p.foto) throw new ErrorNucleo('Esta tarea necesita una foto.');
      await tx.db.insert(evidencias).values({empresaId: tx.empresaId, tareaId: id, ...p.foto, subidaPor: idActor(tx), subidaEn: tx.ahora});
    }
    await resolver(tx, id, 'Resuelto por el área');
    await tx.db.update(tareas).set({
      estado: 'verificada', cerradaPor: idActor(tx), cerradaEn: tx.ahora, cantidadContada: cantidad ?? null, nota: p.nota?.trim() || t.nota, cambio: null,
    }).where(eq(tareas.id, id));
    await registrar(tx, {accion: 'tarea_verificada', ...rastro, detalle: {titulo: t.titulo, contado: cantidad, foto: p.foto?.archivo}});
    return {estado: 'verificada' as const, faltante: 0};
  });
}

/** «Necesito ayuda»: Gerencia lo ve de inmediato. */
export async function reportar(ctx: Ctx, id: string, motivo: string): Promise<void> {
  await enTransaccion(ctx, async (tx) => {
    const t = await abierta(tx, id);
    if (!motivo.trim()) throw new ErrorNucleo('Cuéntanos qué pasa para poder ayudarte.');
    await tx.db.update(tareas).set({estado: 'bloqueada'}).where(eq(tareas.id, id));
    await bloquear(tx, id, motivo.trim(), null);
    await registrar(tx, {accion: 'tarea_bloqueada', operacionId: t.operacionId, tareaId: id, detalle: {titulo: t.titulo, motivo: motivo.trim()}});
  });
}

/** Gerencia responde. La tarea vuelve al área con la solución escrita, para que confirme. */
export async function destrabar(ctx: Ctx, id: string, solucion: string): Promise<void> {
  exigirPerfil(ctx, 'gerencia', 'dueno');
  await enTransaccion(ctx, async (tx) => {
    const t = await abierta(tx, id);
    if (t.estado !== 'bloqueada') throw new ErrorNucleo('Esta tarea ya no está bloqueada.');
    if (!solucion.trim()) throw new ErrorNucleo('Escribe cómo se resuelve.');
    const [b] = await resolver(tx, id, solucion.trim()).returning();
    await tx.db.update(tareas).set({estado: 'pendiente', tomadaPor: null, nota: solucion.trim()}).where(eq(tareas.id, id));
    await registrar(tx, {accion: 'tarea_destrabada', operacionId: t.operacionId, tareaId: id, detalle: {titulo: t.titulo, solucion: solucion.trim()}});
    // La respuesta llega a quien pidió ayuda y a quien esté ahora en el área.
    const quien = await directorio(tx);
    await avisar(tx, {
      clave: `respuesta:${b.id}`, nivel: 1, operacionId: t.operacionId, tareaIds: [id], titulo: `${tx.actor.nombre} respondió`, texto: `${solucion.trim()} (${t.titulo})`,
      a: [...new Map([...quien.una(b.reportadoPor), ...quien.area(t.areaId)].map((p) => [p.id, p])).values()],
    });
  });
}
