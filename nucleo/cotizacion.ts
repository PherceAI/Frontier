import {and, asc, eq, isNull, sql} from 'drizzle-orm';
import {operaciones, operacionVersiones, pagos, recursos, reservas, usuarios, type ItemVersion} from '../lib/db/schema.ts';
import {anticipoDe, conPrecios, totalDe} from '../lib/cotizar.ts';
import {avisar, directorio} from './avisos.ts';
import {registrar} from './bitacora.ts';
import {empresaDe, enTransaccion, ErrorNucleo, exigirPerfil, operacionDe, type Ctx, type Operacion} from './ctx.ts';
import {esEncargo} from './reglas.ts';

// La cotización es el mismo expediente visto con precios. El total siempre sale de las líneas: nadie lo escribe aparte.

/** Lo que cuesta debe ser lo que suma. Se revisa al crear y al cambiar. */
export function exigirCuadre(n: {items: ItemVersion[]; ajusteCentavos?: number; totalCentavos: number}) {
  for (const i of n.items) {
    if (!Number.isInteger(i.cantidad) || i.cantidad < 1) throw new ErrorNucleo(`Revisa cuántos son en «${i.descripcion}».`);
    if (i.veces && (!Number.isInteger(i.veces.n) || i.veces.n < 1)) throw new ErrorNucleo(`Revisa cuántas veces va «${i.descripcion}».`);
    if (i.precioCentavos !== undefined && (!Number.isInteger(i.precioCentavos) || i.precioCentavos < 0)) throw new ErrorNucleo(`Revisa el precio de «${i.descripcion}».`);
  }
  const suma = totalDe(n.items, n.ajusteCentavos);
  if (suma < 0) throw new ErrorNucleo('El descuento es mayor que lo cotizado.');
  if (conPrecios(n) && suma !== n.totalCentavos) throw new ErrorNucleo('El total no cuadra con lo cotizado. Revísalo otra vez.');
}

export const pagadoDe = async (ctx: Ctx, operacionId: string): Promise<number> => {
  const [{n}] = await ctx.db.select({n: sql<number>`coalesce(sum(${pagos.montoCentavos}), 0)::int`}).from(pagos).where(and(eq(pagos.operacionId, operacionId), isNull(pagos.anuladoEn)));
  return n;
};

const vencida = (ctx: Ctx, op: Operacion) => op.estado === 'expirada' || (op.estado === 'tentativa' && op.expiraEn! <= ctx.ahora);
/** Mientras no empiece, el cliente puede aceptarla: también si ya pagó, porque pudo cambiar después. */
const aceptable = (ctx: Ctx, op: Operacion) => !vencida(ctx, op) && (op.estado === 'tentativa' || op.estado === 'confirmada') && op.inicio > ctx.ahora;

/** Lo que ve el cliente al abrir su enlace. Quién lo abre no tiene cuenta: por eso trae solo lo suyo. */
export async function vistaCliente(ctx: Ctx, id: string) {
  const op = await operacionDe(ctx, id);
  if (esEncargo(op)) throw new ErrorNucleo('Ese expediente no existe.');
  const [e, [{datos}], lugares, pagado] = await Promise.all([
    empresaDe(ctx),
    ctx.db.select({datos: operacionVersiones.datos}).from(operacionVersiones).where(and(eq(operacionVersiones.operacionId, id), eq(operacionVersiones.version, op.versionActual))),
    ctx.db.select({nombre: recursos.nombre}).from(reservas).innerJoin(recursos, eq(recursos.id, reservas.recursoId)).where(eq(reservas.operacionId, id)).orderBy(asc(recursos.orden)),
    pagadoDe(ctx, id),
  ]);
  return {
    empresa: e.nombre, zona: e.zonaHoraria, vocabulario: e.vocabulario, numero: op.numero, version: op.versionActual, titulo: op.titulo, cliente: op.cliente, inicio: op.inicio, fin: op.fin,
    cantidad: op.cantidad, ninos: datos.ninos ?? 0, recursos: lugares.map((r) => r.nombre), montaje: datos.montaje, detalles: datos.detalles ?? [],
    // Las notas de antes se escribieron para el equipo: el cliente solo ve las de una cotización hecha paso a paso.
    notas: conPrecios(datos) ? datos.notas : null, items: datos.items,
    ajusteCentavos: datos.ajusteCentavos ?? 0, totalCentavos: op.totalCentavos, pagadoCentavos: pagado, anticipoCentavos: anticipoDe(op.totalCentavos, e.politicas.anticipoPct),
    confirmada: !['tentativa', 'expirada', 'cancelada'].includes(op.estado), cancelada: op.estado === 'cancelada', vencida: vencida(ctx, op), expiraEn: op.expiraEn,
    aceptadaEn: op.aceptadaVersion === op.versionActual ? op.aceptadaEn : null, cambio: op.aceptadaVersion !== null && op.aceptadaVersion !== op.versionActual, puedeAceptar: aceptable(ctx, op),
  };
}
export type VistaCliente = Awaited<ReturnType<typeof vistaCliente>>;

/** El cliente dice que sí a una versión exacta: si cambió mientras la leía, tiene que ver la nueva. Repetirlo no cambia nada. */
export async function aceptar(ctx: Ctx, id: string, version: number): Promise<void> {
  await enTransaccion(ctx, async (tx) => {
    const op = await operacionDe(tx, id);
    if (esEncargo(op)) throw new ErrorNucleo('Ese expediente no existe.');
    if (op.aceptadaVersion === version && op.versionActual === version) return;
    if (!aceptable(tx, op)) throw new ErrorNucleo('Esta cotización ya no se puede aceptar. Escríbenos y la revisamos.');
    if (op.versionActual !== version) throw new ErrorNucleo('La cotización cambió. Revísala otra vez antes de aceptar.');
    await tx.db.update(operaciones).set({aceptadaVersion: version, aceptadaEn: tx.ahora}).where(eq(operaciones.id, id));
    await registrar(tx, {accion: 'cotizacion_aceptada', operacionId: id, detalle: {version}});
    const quien = await directorio(tx);
    const responde = quien.una(op.responsableId ?? op.creadoPor);
    await avisar(tx, {
      clave: `aceptada:${id}:${version}`, nivel: 2, operacionId: id, titulo: `${op.cliente} aceptó la cotización`,
      texto: op.estado === 'tentativa' ? `«${op.titulo}». Falta el anticipo para confirmarla.` : `«${op.titulo}», con los últimos cambios.`,
      a: [...responde, ...quien.jefes('gerencia').filter((p) => !responde.some((r) => r.id === p.id))],
    });
  });
}

/** Quién responde por el evento. Siempre hay alguien: si nadie lo cambia, quien lo cotizó. */
export async function cambiarResponsable(ctx: Ctx, id: string, usuarioId: string): Promise<string> {
  exigirPerfil(ctx, 'gerencia', 'dueno');
  return enTransaccion(ctx, async (tx) => {
    const op = await operacionDe(tx, id);
    const [u] = await tx.db.select({id: usuarios.id, nombre: usuarios.nombre}).from(usuarios).where(and(eq(usuarios.empresaId, tx.empresaId), eq(usuarios.id, usuarioId), eq(usuarios.activo, true)));
    if (!u) throw new ErrorNucleo('Esa persona ya no está en el equipo.');
    if (op.responsableId === u.id) return u.nombre;
    await tx.db.update(operaciones).set({responsableId: u.id}).where(eq(operaciones.id, id));
    await registrar(tx, {accion: 'responsable_cambiado', operacionId: id, detalle: {nombre: u.nombre}});
    await avisar(tx, {clave: `responde:${id}:${u.id}:${tx.ahora.toISOString()}`, nivel: 1, operacionId: id, titulo: `Respondes por «${op.titulo}»`, texto: `${tx.actor.nombre} te dejó a cargo.`, a: (await directorio(tx)).una(u.id)});
    return u.nombre;
  });
}
