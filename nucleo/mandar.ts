import {registrar} from './bitacora.ts';
import {enTransaccion, ErrorNucleo, exigirPerfil, type Ctx} from './ctx.ts';
import {fuentesDe} from './fuentes.ts';

// Mandar desde la Torre: lo que otra aplicación sabe hacer con algo pendiente, a un toque y sin salir de aquí.
// La Torre no toca sus datos: se lo pide, ella decide si todavía se puede, y aquí queda escrito quién lo pidió y qué contestó.

export interface Pedido {app: string; accion: string; datos: Record<string, string | number | boolean>; por: string}
/** `hecho`: falso si se intentó y no salió, por ejemplo si a esa persona no le llegan los avisos. */
export interface Contestado {hecho: boolean; dice: string}

/** `origen` es el del pendiente («lavanderia:…»). Los datos salen de lo que contó la aplicación, nunca de la pantalla. */
export async function mandar(ctx: Ctx, {origen, accion}: {origen: string; accion: string}, pedir: (p: Pedido) => Promise<Contestado>): Promise<Contestado> {
  exigirPerfil(ctx, 'gerencia', 'dueno');
  const corte = origen.indexOf(':');
  const f = (await fuentesDe(ctx)).find((x) => x.clave === origen.slice(0, corte));
  if (f && f.estado !== 'viva') throw new ErrorNucleo(`Ahora no logro hablar con ${f.nombre}. Intenta en un momento.`);
  const p = f?.pulso?.pendientes.find((x) => x.clave === origen.slice(corte + 1));
  const a = p?.acciones.find((x) => x.clave === accion);
  if (!f || !p || !a) throw new ErrorNucleo('Eso ya no está pendiente.');
  const r = await pedir({app: f.clave, accion: a.clave, datos: a.datos, por: ctx.actor.nombre});
  await enTransaccion(ctx, (tx) => registrar(tx, {accion: 'app_mandada', detalle: {app: f.nombre, que: a.texto, sobre: p.texto, hecho: r.hecho, dice: r.dice}}));
  return r;
}
