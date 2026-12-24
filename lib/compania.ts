import {enumerar} from './cambios.ts';
import {cuando} from './fechas.ts';

// Lo que Torre comenta al entrar a cada pantalla: una frase sobre lo que la persona tiene delante, sacada de los datos.
// Si no hay nada que valga la pena decir, se calla. El consejo va primero; los números, solo si ayudan a decidir.

interface TareaVista {estado: string; venceEn: Date; activaEn: Date; quien: string | null}
interface Reserva {id: string; titulo: string; estado: string; inicio: Date; fin: Date; luces: TareaVista[]}
export interface LoQueVe {
  ahora: Date;
  zona: string;
  eventos: Reserva[];
  ordenes: Reserva[];
  areas: {nombre: string; enTurno: string[]; luces: unknown[]}[];
  personas: {enTurno: boolean}[];
}

const cuantas = (n: number, una: string, varias: string) => (n === 1 ? `1 ${una}` : `${n} ${varias}`);
const abiertas = (r: Reserva) => r.luces.filter((l) => l.estado !== 'verificada');
const listas = (r: Reserva) => r.luces.length - abiertas(r).length;

/** De una reserva: lo que la frena, o cuánto le falta. */
function deReserva(r: Reserva, ahora: Date): string {
  if (r.estado === 'tentativa') return 'Todavía no se confirma: con el anticipo reparto las tareas a cada área.';
  const mal = r.luces.filter((l) => l.estado === 'bloqueada').length;
  if (mal) return `${mal === 1 ? 'Alguien pidió' : `${mal} personas pidieron`} ayuda aquí. Empieza por ahí.`;
  const tarde = abiertas(r).filter((l) => l.venceEn < ahora).length;
  if (tarde) return `${tarde === 1 ? 'Una tarea se atrasó' : `${tarde} tareas se atrasaron`}. Puedes pasarla${tarde === 1 ? '' : 's'} a otra persona desde aquí.`;
  const faltan = abiertas(r).length;
  if (!r.luces.length) return 'Aquí no hay tareas repartidas.';
  return faltan ? `${faltan === 1 ? 'Falta 1 tarea' : `Faltan ${faltan} tareas`} y todas van a tiempo.` : 'Aquí ya está todo listo.';
}

/** Una frase por pantalla, y una por reserva para su expediente. */
export function compania({ahora, zona, eventos, ordenes, areas, personas}: LoQueVe): {pantallas: Record<string, string>; reservas: Record<string, string>} {
  const [sigue] = eventos.filter((e) => e.inicio > ahora && e.estado === 'confirmada');
  const enCasa = eventos.filter((e) => e.inicio <= ahora && e.fin > ahora).length;
  const porConfirmar = eventos.filter((e) => e.estado === 'tentativa').length;
  const toca = ordenes.filter((o) => o.luces.some((l) => l.activaEn <= ahora && l.estado !== 'verificada'));
  const sinNadie = toca.filter((o) => o.luces.every((l) => !l.quien)).length;
  const estan = personas.filter((p) => p.enTurno).length;
  const solas = areas.filter((a) => a.luces.length && !a.enTurno.length).map((a) => a.nombre);
  return {
    pantallas: {
      '/panel': sigue ? `Lo próximo es «${sigue.titulo}», ${cuando(sigue.inicio, ahora, zona)}. ${sigue.luces.length ? `Lleva ${listas(sigue)} de ${sigue.luces.length} tareas listas.` : ''}`.trim() : enCasa ? `Hay ${cuantas(enCasa, 'reserva', 'reservas')} en la casa y nada nuevo por empezar.` : 'La agenda está libre. Cuando reserves algo, lo sigo desde aquí.',
      '/panel/ordenes': !toca.length ? 'No hay órdenes abiertas. Si necesitas algo, pídemelo y busco quién lo haga.' : sinNadie ? `${sinNadie === 1 ? '1 orden todavía no tiene' : `${sinNadie} órdenes todavía no tienen`} quién la${sinNadie === 1 ? '' : 's'} haga.` : `${cuantas(toca.length, 'orden abierta, y ya tiene', 'órdenes abiertas, y todas tienen')} encargado.`,
      '/panel/calendario': porConfirmar ? porConfirmar === 1 ? 'Hay 1 reserva sin confirmar. Es la de borde punteado.' : `Hay ${porConfirmar} reservas sin confirmar. Son las de borde punteado.` : 'Toca un día libre para reservar. Yo cuido que nada se cruce.',
      '/panel/equipo': solas.length ? `${enumerar(solas, 3)} ${solas.length === 1 ? 'tiene' : 'tienen'} tareas y nadie en turno.` : estan ? `${cuantas(estan, 'persona está', 'personas están')} en turno. Donde hay trabajo, hay alguien.` : 'Nadie ha marcado su turno todavía.',
      '/panel/nuevo': 'Llena lo que sepas. Al confirmar, reparto las tareas a cada área.',
      '/panel/espacios': 'Con estos lugares cuido que dos reservas no se crucen.',
    },
    reservas: Object.fromEntries(eventos.map((e) => [e.id, deReserva(e, ahora)])),
  };
}

/** Lo que diría en esta dirección, o nada si no tiene qué decir. */
export function fraseDe(ruta: string, c: ReturnType<typeof compania>): string | null {
  const [, id, resto] = /^\/panel\/eventos\/([^/]+)(\/.*)?$/.exec(ruta) ?? [];
  if (id) return resto ? 'Cambia lo que haga falta. Antes de guardar te digo a quién afecta.' : c.reservas[id] ?? null;
  return c.pantallas[ruta] ?? null;
}
