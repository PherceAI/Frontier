import {and, asc, desc, eq} from 'drizzle-orm';
import {carta} from '../lib/db/schema.ts';
import {registrar} from './bitacora.ts';
import {enTransaccion, ErrorNucleo, exigirPerfil, type Ctx} from './ctx.ts';

// La carta: lo que se ofrece y cuánto vale. Cambiar un precio no cambia lo ya cotizado, que guarda el suyo.

export interface EnCarta {
  id: string;
  nombre: string;
  categoria: string | null;
  precioCentavos: number;
  porPersona: boolean;
  incluye: string[];
}

export function cartaDe(ctx: Ctx): Promise<EnCarta[]> {
  exigirPerfil(ctx, 'gerencia', 'dueno');
  return ctx.db.select({id: carta.id, nombre: carta.nombre, categoria: carta.categoria, precioCentavos: carta.precioCentavos, porPersona: carta.porPersona, incluye: carta.incluye}).from(carta)
    .where(and(eq(carta.empresaId, ctx.empresaId), eq(carta.activo, true))).orderBy(asc(carta.orden), asc(carta.nombre));
}

export async function guardarEnCarta(ctx: Ctx, c: Omit<EnCarta, 'id'> & {id?: string}): Promise<string> {
  exigirPerfil(ctx, 'gerencia', 'dueno');
  const nombre = c.nombre.trim().replace(/\s+/g, ' ');
  const incluye = c.incluye.map((x) => x.trim().replace(/\s+/g, ' ')).filter(Boolean).slice(0, 30);
  if (!nombre) throw new ErrorNucleo('Escribe el nombre.');
  if (!Number.isInteger(c.precioCentavos) || c.precioCentavos < 0) throw new ErrorNucleo('Escribe el precio. Ejemplo: 18 o 18,50');
  return enTransaccion(ctx, async (tx) => {
    const datos = {nombre, categoria: c.categoria, precioCentavos: c.precioCentavos, porPersona: c.porPersona, incluye};
    const todos = await tx.db.select().from(carta).where(eq(carta.empresaId, tx.empresaId)).orderBy(desc(carta.orden));
    const igual = todos.find((x) => x.nombre.toLowerCase() === nombre.toLowerCase() && x.id !== c.id);
    if (igual?.activo) throw new ErrorNucleo(`Ya existe «${igual.nombre}».`);
    if (c.id) {
      const antes = todos.find((x) => x.id === c.id && x.activo);
      if (!antes) throw new ErrorNucleo('Eso ya no está en la lista.');
      if (igual) throw new ErrorNucleo(`«${igual.nombre}» existió antes. Agrégalo de nuevo o usa otro nombre.`);
      await tx.db.update(carta).set(datos).where(eq(carta.id, c.id));
      await registrar(tx, {accion: 'carta_cambiada', detalle: {antes: antes.nombre, nombre}});
      return c.id;
    }
    // Lo que se quitó y vuelve es lo mismo de antes, con lo nuevo encima.
    const [{id}] = igual ? await tx.db.update(carta).set({...datos, activo: true}).where(eq(carta.id, igual.id)).returning({id: carta.id})
      : await tx.db.insert(carta).values({...datos, empresaId: tx.empresaId, orden: (todos[0]?.orden ?? -1) + 1}).returning({id: carta.id});
    await registrar(tx, {accion: 'carta_agregada', detalle: {nombre}});
    return id;
  });
}

export async function quitarDeCarta(ctx: Ctx, id: string): Promise<void> {
  exigirPerfil(ctx, 'gerencia', 'dueno');
  await enTransaccion(ctx, async (tx) => {
    const [c] = await tx.db.update(carta).set({activo: false}).where(and(eq(carta.empresaId, tx.empresaId), eq(carta.id, id), eq(carta.activo, true))).returning();
    if (!c) throw new ErrorNucleo('Eso ya no está en la lista.');
    await registrar(tx, {accion: 'carta_quitada', detalle: {nombre: c.nombre}});
  });
}
