import {and, asc, eq, sql} from 'drizzle-orm';
import {areas, excepciones, operaciones, operacionVersiones, pagos, reglas, tareas, type EstadoOperacion} from '../lib/db/schema.ts';
import {dinero} from '../lib/dinero.ts';
import {avisar, directorio} from './avisos.ts';
import {registrar} from './bitacora.ts';
import {empresaDe, enTransaccion, ErrorNucleo, exigirPerfil, idActor, operacionDe, type Ctx, type Operacion} from './ctx.ts';
import {explotar} from './reglas.ts';
import {descartarExcepcion, liberarVencidas, reabrir} from './reservas.ts';

// Dos caminos para confirmar: llega el anticipo o alguien autorizado aprueba una excepción. Al confirmar nacen las tareas.

export const anticipoDe = (totalCentavos: number, pct: number) => Math.ceil((totalCentavos * pct) / 100);

export async function confirmar(tx: Ctx, op: Operacion, via: 'anticipo' | 'excepcion') {
  await tx.db.update(operaciones).set({estado: 'confirmada', confirmadaVia: via, confirmadaEn: tx.ahora, expiraEn: null}).where(eq(operaciones.id, op.id));
  const [{datos}] = await tx.db.select().from(operacionVersiones)
    .where(and(eq(operacionVersiones.operacionId, op.id), eq(operacionVersiones.version, op.versionActual)));
  const activas = await tx.db.select().from(reglas).where(and(eq(reglas.empresaId, tx.empresaId), eq(reglas.activa, true))).orderBy(asc(reglas.orden));
  const deArea = new Map((await tx.db.select().from(areas).where(eq(areas.empresaId, tx.empresaId))).map((a) => [a.clave, a.id]));
  const derivados = explotar({...datos, clase: op.clase, inicio: op.inicio, fin: op.fin, via}, activas, tx.ahora, (await empresaDe(tx)).zonaHoraria);
  if (derivados.length) {
    await tx.db.insert(tareas).values(derivados.map(({area, ...d}) => ({
      ...d, empresaId: tx.empresaId, operacionId: op.id, areaId: deArea.get(area)!, versionOperacion: op.versionActual,
    }))).onConflictDoNothing();
  }
  await registrar(tx, {accion: 'operacion_confirmada', operacionId: op.id, detalle: {via, tareas: derivados.length}});
}

export async function registrarPago(
  ctx: Ctx, operacionId: string, montoCentavos: number, referencia: string | null,
): Promise<{estado: EstadoOperacion; faltaCentavos: number}> {
  exigirPerfil(ctx, 'gerencia', 'dueno');
  if (!Number.isInteger(montoCentavos) || montoCentavos <= 0) throw new ErrorNucleo('El monto debe ser mayor a cero.');
  return enTransaccion(ctx, async (tx) => {
    await liberarVencidas(tx);
    let op = await operacionDe(tx, operacionId);
    if (op.estado === 'cancelada' || op.estado === 'cerrada') throw new ErrorNucleo('Este expediente ya está cerrado.');
    op = await reabrir(tx, op);
    const [{pagado}] = await tx.db.select({pagado: sql<number>`coalesce(sum(${pagos.montoCentavos}), 0)::int`}).from(pagos).where(eq(pagos.operacionId, op.id));
    if (pagado + montoCentavos > op.totalCentavos) throw new ErrorNucleo('El pago supera el valor total del expediente.');
    await tx.db.insert(pagos).values({empresaId: tx.empresaId, operacionId: op.id, montoCentavos, referencia, registradoPor: idActor(tx), registradoEn: tx.ahora});
    await registrar(tx, {accion: 'pago_registrado', operacionId: op.id, detalle: {montoCentavos, referencia}});
    if (op.estado !== 'tentativa') return {estado: op.estado, faltaCentavos: 0};

    const {politicas} = await empresaDe(tx);
    const falta = anticipoDe(op.totalCentavos, politicas.anticipoPct) - pagado - montoCentavos;
    if (falta > 0) return {estado: 'tentativa', faltaCentavos: falta};
    await descartarExcepcion(tx, op.id, 'Ya no hizo falta: llegó el anticipo');
    await confirmar(tx, op, 'anticipo');
    return {estado: 'confirmada', faltaCentavos: 0};
  });
}

export async function pedirExcepcion(ctx: Ctx, operacionId: string, motivo: string): Promise<{id: string}> {
  exigirPerfil(ctx, 'gerencia', 'dueno');
  return enTransaccion(ctx, async (tx) => {
    if (!motivo.trim()) throw new ErrorNucleo('Escribe el motivo de la excepción.');
    await liberarVencidas(tx);
    const op = await reabrir(tx, await operacionDe(tx, operacionId));
    if (op.estado !== 'tentativa') throw new ErrorNucleo('Solo una reserva sin confirmar necesita excepción.');
    const [previa] = await tx.db.select().from(excepciones).where(and(eq(excepciones.operacionId, op.id), eq(excepciones.estado, 'pendiente')));
    if (previa) throw new ErrorNucleo('Ya hay una excepción pendiente de respuesta.');
    const [ex] = await tx.db.insert(excepciones).values({
      empresaId: tx.empresaId, operacionId: op.id, tipo: 'confirmar_sin_anticipo', motivo: motivo.trim(), estado: 'pendiente',
      solicitadaPor: idActor(tx), solicitadaEn: tx.ahora,
    }).returning({id: excepciones.id});
    await registrar(tx, {accion: 'excepcion_solicitada', operacionId: op.id, detalle: {motivo: motivo.trim()}});
    const {politicas} = await empresaDe(tx);
    await avisar(tx, {
      clave: `excepcion:${ex.id}`, nivel: 2, operacionId: op.id, titulo: 'Espera tu decisión',
      texto: `Confirmar «${op.titulo}» sin anticipo, por ${dinero(op.totalCentavos)}. ${motivo.trim()}`, a: (await directorio(tx)).jefes(...politicas.aprobadores),
    });
    return ex;
  });
}

export async function resolverExcepcion(ctx: Ctx, id: string, aprobar: boolean, nota: string | null): Promise<void> {
  await enTransaccion(ctx, async (tx) => {
    const {politicas} = await empresaDe(tx);
    exigirPerfil(tx, ...politicas.aprobadores);
    const [ex] = await tx.db.select().from(excepciones).where(and(eq(excepciones.empresaId, tx.empresaId), eq(excepciones.id, id)));
    if (!ex) throw new ErrorNucleo('Esa excepción no existe.');
    if (ex.estado !== 'pendiente') throw new ErrorNucleo('Esta excepción ya fue resuelta.');
    await tx.db.update(excepciones)
      .set({estado: aprobar ? 'aprobada' : 'rechazada', resueltaPor: idActor(tx), resueltaEn: tx.ahora, nota}).where(eq(excepciones.id, id));
    await registrar(tx, {accion: aprobar ? 'excepcion_aprobada' : 'excepcion_rechazada', operacionId: ex.operacionId, detalle: {motivo: ex.motivo, nota}});
    await avisar(tx, {
      clave: `decision:${id}`, nivel: 2, operacionId: ex.operacionId, titulo: aprobar ? 'Excepción aprobada' : 'Excepción rechazada',
      texto: `${tx.actor.nombre} ${aprobar ? 'aprobó' : 'rechazó'} confirmar «${(await operacionDe(tx, ex.operacionId)).titulo}» sin anticipo.`, a: (await directorio(tx)).una(ex.solicitadaPor),
    });
    if (!aprobar) return;
    await liberarVencidas(tx);
    await confirmar(tx, await reabrir(tx, await operacionDe(tx, ex.operacionId)), 'excepcion');
  });
}
