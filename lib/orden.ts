import type {OrdenPedido} from '../nucleo/orden.ts';
import {cuantoDe} from './cotizar.ts';
import {fechaLarga, horaLocal, variosDias} from './fechas.ts';

// La orden de pedido en texto, con el orden de la hoja de siempre, para pegarla en el grupo de WhatsApp. No lleva dinero.

export const numeroDe = (n: number) => String(n).padStart(4, '0');

/** «45 (40 adultos y 5 niños)» */
export const cuantosSon = (cantidad: number, ninos: number) => (ninos ? `${cantidad} (${cantidad - ninos} adultos y ${ninos} ${ninos === 1 ? 'niño' : 'niños'})` : String(cantidad));

export function textoDeOrden(o: OrdenPedido, {zona, menu}: {zona: string; menu: string}): string {
  const dia = (d: Date) => fechaLarga(d, zona);
  const hora = (d: Date) => horaLocal(d, zona);
  const comida = o.items.filter((i) => i.categoria === menu);
  const otros = o.items.filter((i) => i.categoria !== menu);
  const parte = (titulo: string, lineas: string[]) => (lineas.length ? ['', `*${titulo}*`, ...lineas] : []);
  return [
    `*ORDEN DE PEDIDO ${numeroDe(o.numero)}*${o.version > 1 ? ` (versión ${o.version})` : ''}`,
    ...(o.confirmada ? [] : ['*TODAVÍA SIN CONFIRMAR*']),
    '',
    ...(variosDias(o.inicio, o.fin) ? [`Llegan: ${dia(o.inicio)}, ${hora(o.inicio)}`, `Se van: ${dia(o.fin)}, ${hora(o.fin)}`] : [`Fecha: ${dia(o.inicio)}`, `Hora: ${hora(o.inicio)} a ${hora(o.fin)}`]),
    `Evento: ${o.titulo}`,
    `Cliente: ${o.cliente}`,
    ...(o.recursos.length ? [`Lugar: ${o.recursos.join(' y ')}`] : []),
    `Personas: ${cuantosSon(o.cantidad, o.ninos)}`,
    ...parte('MENÚ', comida.flatMap((i, n) => [...(n ? [''] : []), cuantoDe(i), ...(i.hora ? [`Se sirve: ${i.hora}`] : []), ...i.incluye.map((x) => `- ${x}`)])),
    ...parte('SALÓN', [...(o.montaje ? [`Montaje: ${o.montaje}`] : []), ...o.detalles.map((d) => `${d.nombre}: *${d.valor.toUpperCase()}*`)]),
    ...parte('ADEMÁS', otros.map((i) => `- ${cuantoDe(i)}${i.hora ? `, a las ${i.hora}` : ''}`)),
    ...parte('NO OLVIDAR', o.notas ? [o.notas] : []),
    '',
    `Responde: ${o.responde ?? 'Gerencia'}`,
  ].join('\n');
}
