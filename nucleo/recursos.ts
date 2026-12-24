import {and, eq, gt} from 'drizzle-orm';
import {operaciones, recursos, reservas} from '../lib/db/schema.ts';
import {registrar} from './bitacora.ts';
import {empresaDe, enTransaccion, ErrorNucleo, exigirPerfil, type Ctx} from './ctx.ts';

// Los espacios que se reservan (salones, camiones…). Quitar uno no borra su historia: deja de ofrecerse.

export async function guardarRecurso(ctx: Ctx, r: {id?: string; nombre: string; capacidad: number | null}): Promise<void> {
  exigirPerfil(ctx, 'gerencia', 'dueno');
  const nombre = r.nombre.trim().replace(/\s+/g, ' ');
  const {capacidad} = r;
  if (!nombre) throw new ErrorNucleo('Escribe el nombre.');
  if (capacidad !== null && (!Number.isInteger(capacidad) || capacidad < 1 || capacidad > 100_000)) throw new ErrorNucleo('La capacidad debe ser un número mayor a cero.');
  await enTransaccion(ctx, async (tx) => {
    const todos = await tx.db.select().from(recursos).where(eq(recursos.empresaId, tx.empresaId));
    const igual = todos.find((x) => x.nombre.toLowerCase() === nombre.toLowerCase() && x.id !== r.id);
    if (igual?.activo) throw new ErrorNucleo(`Ya existe «${igual.nombre}».`);
    if (r.id) {
      const antes = todos.find((x) => x.id === r.id && x.activo);
      if (!antes) throw new ErrorNucleo('Ese espacio ya no existe.');
      if (igual) throw new ErrorNucleo(`«${igual.nombre}» existió antes. Agrégalo de nuevo o usa otro nombre.`);
      await tx.db.update(recursos).set({nombre, capacidad}).where(eq(recursos.id, r.id));
      await registrar(tx, {accion: 'recurso_cambiado', detalle: {antes: antes.nombre, nombre, capacidad}});
      return;
    }
    // El que se quitó y vuelve conserva su historia.
    if (igual) await tx.db.update(recursos).set({nombre, capacidad, activo: true}).where(eq(recursos.id, igual.id));
    else {
      const {vocabulario} = await empresaDe(tx);
      await tx.db.insert(recursos).values({empresaId: tx.empresaId, tipo: vocabulario.recurso.toLowerCase(), nombre, capacidad, orden: Math.max(-1, ...todos.map((x) => x.orden)) + 1});
    }
    await registrar(tx, {accion: 'recurso_agregado', detalle: {nombre, capacidad}});
  });
}

export async function quitarRecurso(ctx: Ctx, id: string): Promise<void> {
  exigirPerfil(ctx, 'gerencia', 'dueno');
  await enTransaccion(ctx, async (tx) => {
    const [r] = await tx.db.select().from(recursos).where(and(eq(recursos.empresaId, tx.empresaId), eq(recursos.id, id), eq(recursos.activo, true)));
    if (!r) throw new ErrorNucleo('Ese espacio ya no existe.');
    const [ocupado] = await tx.db.select({titulo: operaciones.titulo}).from(reservas).innerJoin(operaciones, eq(operaciones.id, reservas.operacionId))
      .where(and(eq(reservas.recursoId, id), eq(reservas.activa, true), gt(reservas.hasta, tx.ahora))).limit(1);
    if (ocupado) throw new ErrorNucleo(`«${r.nombre}» está reservado para «${ocupado.titulo}». Cámbiale el lugar primero.`);
    await tx.db.update(recursos).set({activo: false}).where(eq(recursos.id, id));
    await registrar(tx, {accion: 'recurso_quitado', detalle: {nombre: r.nombre}});
  });
}
