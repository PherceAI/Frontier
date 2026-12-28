import {empresaActual} from '@/lib/auth/cookies.ts';
import {fechaLocal} from '@/lib/fechas.ts';
import {cartaDe} from '@/nucleo/carta.ts';
import {catalogo} from '@/nucleo/consultas.ts';
import type {Ctx} from '@/nucleo/ctx.ts';
import {clasesDe} from '@/nucleo/reglas.ts';
import {cotizaDe} from '@/rubros/index.ts';
import type {Datos} from './cotizar.tsx';

/** Lo que hace falta para preguntar: lugares, precios y cómo cotiza este negocio. */
export async function datosParaCotizar(ctx: Ctx): Promise<Datos> {
  const [e, c, carta] = await Promise.all([empresaActual(), catalogo(ctx), cartaDe(ctx)]);
  return {
    hoy: fechaLocal(ctx.ahora, e.zonaHoraria), clases: clasesDe(e.vocabulario), lugar: {uno: e.vocabulario.recurso, varios: e.vocabulario.recursos}, cotiza: cotizaDe(e.rubro), carta,
    recursos: c.recursos.map(({id, nombre, capacidad}) => ({id, nombre, capacidad})), tipos: c.categorias.map(({clave, nombre, sinonimos}) => ({clave, nombre, sinonimos})),
    anticipoPct: e.politicas.anticipoPct, tentativaHoras: e.politicas.tentativaHoras,
  };
}
