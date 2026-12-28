import {horaLocal} from './fechas.ts';

// Lo que Torre le cuenta a quien pidió algo: quién lo tiene ahora y todo lo que ha pasado, sin tener que ir a preguntar.

const corto = (n: string | null) => n?.split(' ')[0] ?? 'Alguien';
const PASADO = ['tarea_pasada', 'tarea_callada', 'tarea_reclamada'];

export interface Paso {accion: string; /** Nulo: quien mira. */ quien: string | null; jefe: boolean; detalle: Record<string, unknown>; en: Date}
export interface PedidoVisto {
  area: string;
  estado: string;
  porRevisar: boolean;
  prometeEn: Date | null;
  confirmada: boolean;
  quien: string | null;
  sigue: string | null;
  cerro: string | null;
  sinQuien: boolean | null;
  motivo: string | null;
  pasos: Paso[];
}

export interface ComoVa {
  /** Lo que dice Torre. */
  dice: string;
  /** En manos de quién está, y qué se sabe de esa persona. Nombre nulo: lo ve Gerencia o todavía se busca. */
  mano: {nombre: string | null; titulo: string; detalle: string};
  /** Lo que espera de quien lo pidió. */
  pregunta: 'llego' | 'enterado' | null;
  animo: 'bien' | 'busca' | 'apuro' | 'listo';
}

export function comoVa(p: PedidoVisto, ahora: Date, zona: string): ComoVa {
  const hora = (d: Date) => horaLocal(d, zona);
  const fallo = p.pasos.findLast((x) => PASADO.includes(x.accion));
  const q = corto(p.quien);
  if (p.estado === 'cancelada') {
    const quien = corto(p.pasos.findLast((x) => x.accion === 'encargo_retirado')?.quien ?? null);
    return {dice: `${quien} dice que hoy no se puede. Avísale a quien lo espera.`, mano: {nombre: null, titulo: 'Hoy no se puede', detalle: `Lo decidió ${quien}`}, pregunta: 'enterado', animo: 'bien'};
  }
  if (p.estado === 'verificada') {
    const hizo = corto(p.cerro);
    if (p.porRevisar) return {dice: `${hizo} ya terminó. Gerencia está mirando la foto.`, mano: {nombre: p.cerro, titulo: `${hizo} ya terminó`, detalle: 'Falta que miren la foto'}, pregunta: null, animo: 'listo'};
    const a = p.pasos.findLast((x) => x.accion === 'tarea_verificada')?.en;
    return {dice: `${hizo} dice que ya está. ¿Llegó bien?`, mano: {nombre: p.cerro, titulo: `Lo hizo ${hizo}`, detalle: a ? `A las ${hora(a)}` : ''}, pregunta: 'llego', animo: 'listo'};
  }
  if (p.estado === 'bloqueada') {
    if (!p.sinQuien) return {dice: `No se puede por ahora: ${p.motivo?.toLowerCase() ?? 'falta algo'}. Gerencia lo está resolviendo.`, mano: {nombre: null, titulo: 'Lo resuelve Gerencia', detalle: p.motivo ?? ''}, pregunta: null, animo: 'apuro'};
    const otraVez = fallo?.accion === 'tarea_reclamada';
    return {dice: otraVez ? 'Ya van dos veces. Se lo pasé a Gerencia.' : 'Nadie puede en este momento. Gerencia decide quién va.', mano: {nombre: null, titulo: 'Decide Gerencia', detalle: 'Ya lo sabe'}, pregunta: null, animo: 'apuro'};
  }
  if (!p.quien) return {dice: `Estoy buscando quién vaya en ${p.area}. Te digo apenas haya alguien.`, mano: {nombre: null, titulo: 'Buscando quién vaya', detalle: `En ${p.area}`}, pregunta: null, animo: 'busca'};
  if (p.confirmada) {
    const promete = p.prometeEn && p.prometeEn > ahora ? hora(p.prometeEn) : null;
    return {dice: promete ? `${q} va a las ${promete}. Yo le pregunto.` : `Va ${q}. Yo le hago seguimiento.`, mano: {nombre: p.quien, titulo: `Lo tiene ${q}`, detalle: promete ? `Va a las ${promete}` : 'Dijo: yo voy'}, pregunta: null, animo: 'bien'};
  }
  const mano = {nombre: p.quien, titulo: `Le pregunté a ${q}`, detalle: 'Todavía no contesta'};
  if (p.sigue) return {dice: `${corto(p.sigue)} ${fallo?.accion === 'tarea_callada' ? 'no contesta' : 'no puede'}. Ya le pregunté a ${q}.`, mano, pregunta: null, animo: 'busca'};
  if (fallo?.accion === 'tarea_reclamada') return {dice: `Le avisé a ${q} que no ha llegado.`, mano: {...mano, titulo: `Le avisé a ${q}`}, pregunta: null, animo: 'busca'};
  return {dice: fallo ? `Sigo buscando. Ahora le pregunté a ${q}.` : `Se lo pedí a ${q}. Te digo apenas conteste.`, mano, pregunta: null, animo: 'busca'};
}

/** Cada cosa que pasó, contada a quien lo pidió. */
export function loQuePaso({accion, quien, jefe, detalle: d}: Paso, zona: string): string {
  if (quien === null && accion !== 'encargo_creado' && accion !== 'tarea_reclamada') return accion === 'tarea_verificada' ? 'Dijiste que ya está' : accion === 'encargo_retirado' ? 'Dijiste que ya no hace falta' : accion === 'tarea_pasada' ? 'Dijiste que no puedes' : 'Dijiste: yo voy';
  const q = corto(quien);
  const a = corto((d.a as string | undefined) ?? null);
  switch (accion) {
    case 'encargo_creado': return 'Lo pediste';
    case 'tarea_asignada': return jefe ? `${q} mandó a ${a}` : `Le pregunté a ${a}`;
    case 'tarea_tomada': return d.en ? `${q} va a las ${horaLocal(new Date(String(d.en)), zona)}` : `${q} dijo: yo voy`;
    case 'tarea_pasada': return d.a ? `${q} no puede y propuso a ${a}` : `${q} no puede ahora`;
    case 'tarea_callada': return `${a} no contestó`;
    case 'tarea_sin_quien': return 'Nadie puede. Decide Gerencia';
    case 'tarea_sigue': return `${q} dijo que todavía va`;
    case 'tarea_bloqueada': return `${q} avisó: ${String(d.motivo ?? `faltan ${d.faltante}`).toLowerCase()}`;
    case 'tarea_destrabada': return `${q} respondió: ${String(d.solucion)}`;
    case 'tarea_verificada': return `${q} dijo: ya está`;
    case 'tarea_reclamada': return 'Avisaste que no ha llegado';
    case 'tarea_relevo': return `${q} salió de turno`;
    default: return `${q} dijo que hoy no se puede`;
  }
}
