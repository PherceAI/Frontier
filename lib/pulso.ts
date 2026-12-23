import type {Franja} from '../nucleo/consultas.ts';

/** Cuántas tareas van a tiempo, con los datos de verdad: lo trabado y lo vencido no cuenta. */
export function pulso(lista: Franja[]) {
  const luces = lista.flatMap((f) => f.luces);
  const mal = luces.filter((l) => l.trabada && l.estado !== 'verificada');
  return {total: luces.length, mal: mal.length, bien: luces.length - mal.length, riesgo: mal.filter((l) => l.nivel === 'rojo').length};
}
