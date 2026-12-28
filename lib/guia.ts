import type {Viene} from '../nucleo/consultas.ts';
import type {Evidencia} from './db/schema.ts';

// Lo que Torre le dice a quien está trabajando, según lo que tiene delante. Son reglas y frases cortas: se leen de pie y de un vistazo.
// Aliada, no policía: nunca reclama, siempre dice cuál es el siguiente paso.

const PRISA_MIN = 20;

export interface Situacion {
  nombre: string;
  /** «Buenos días», según la hora. */
  saludo: string;
  enTurno: boolean;
  sinArea: boolean;
  hechas: number;
}

export interface TareaGuiada {
  evidencia: Evidencia;
  puntos: string[];
  venceEn: Date;
  vencida: boolean;
  bloqueo: string | null;
  /** Está parada porque nadie puede ir. */
  sinQuien: boolean;
  cambio: string | null;
  devuelta: boolean;
  /** Torre le preguntó cómo va y todavía no contesta. */
  pregunta: boolean;
  /** Dijo «yo voy», y sigue siendo suya hasta que otra persona diga que va. */
  esMia: boolean;
  deOtro: boolean;
  tomadaPor: string | null;
  /** Quien la tiene ya dijo que va. */
  confirmada: boolean;
  /** Es mía, pero se le está preguntando a esta otra persona. */
  preguntando: string | null;
  /** La hora que prometió. */
  promete: string | null;
  /** Alguien del equipo la pidió y la está esperando. */
  pide: string | null;
  /** Gerencia la escogió por su nombre. */
  encargo: string | null;
  viene: Viene | null;
}

/** El siguiente paso de la tarea que tiene en pantalla: una sola pregunta, o una sola noticia. */
export function guiaTarea(t: TareaGuiada, s: Situacion, ahora: Date): string {
  if (t.cambio) return 'Cambió algo. Mira qué es distinto antes de seguir.';
  if (t.devuelta) return 'Casi. Falta un detalle, abajo te digo cuál.';
  if (t.sinQuien) return 'Nadie puede en este momento. Gerencia decide quién va.';
  if (t.bloqueo) return 'Gerencia ya lo sabe. Si se arregla antes, cuéntamelo aquí.';
  if (t.preguntando) return `Le pregunté a ${t.preguntando}. Hasta que diga que sí, sigue contigo.`;
  const otra = t.tomadaPor?.split(' ')[0] ?? 'Alguien';
  if (t.deOtro) return t.confirmada ? `Va ${otra}. Si la hiciste tú, dímelo.` : `Le pregunté a ${otra}. Si puedes tú, dímelo.`;
  if (!t.esMia) {
    if (t.encargo) return `${t.encargo}, de Gerencia, te necesita en esto. ¿Vas?`;
    if (t.viene?.que === 'reclamada') return `${t.viene.quien} dice que no ha llegado. ¿Vas a ver?`;
    if (t.viene?.que === 'callada') return `No encuentro a ${t.viene.quien}. ¿Puedes ir tú?`;
    if (t.viene) return t.viene.aMi ? `${t.viene.quien} no puede y pensó en ti. ¿Vas?` : `${t.viene.quien} no puede. ¿Vas tú?`;
    if (t.vencida) return 'Esta se atrasó y nadie la tiene. ¿Me ayudas con ella?';
    if (t.pide) return `${t.pide} necesita esto. ¿Vas tú?`;
    return s.hechas ? 'Sigue esta. ¿Vas tú?' : `${s.saludo}, ${s.nombre}. Empecemos por aquí.`;
  }
  if (t.pregunta) return t.pide ? `¿Ya está? ${t.pide} está pendiente.` : '¿Cómo vas? Un toque y sigo pendiente contigo.';
  if (t.vencida) return 'Se pasó la hora, pero todavía cuenta. ¿La cerramos o pedimos ayuda?';
  if (t.promete) return `Perfecto. A las ${t.promete} te pregunto.${t.pide ? ` ${t.pide} ya lo sabe.` : ''}`;
  const quedan = Math.ceil((t.venceEn.getTime() - ahora.getTime()) / 60_000);
  if (t.pide && t.evidencia === 'confirmacion' && !t.puntos.length) return `${t.pide} ya sabe que vas tú.`;
  if (quedan <= PRISA_MIN) return `Quedan ${quedan} ${quedan === 1 ? 'minuto' : 'minutos'}. Vamos, que llegamos.`;
  if (t.evidencia === 'numero') return 'Cuenta con calma y escribe el número. Yo hago la resta.';
  if (t.evidencia === 'foto') return 'Cuando termines, tómale una foto y la cierro.';
  return t.puntos.length ? 'Vamos punto por punto. Marca cada uno al terminarlo.' : 'Cuando termines, dime y te digo qué sigue.';
}

const RATOS = [10, 20, 30];
/** «En un rato»: en cuántos minutos. Solo lo que cabe en el plazo; si ya casi se acaba, lo más pronto. */
export function ratos(venceEn: Date, ahora: Date): number[] {
  const quedan = Math.floor((venceEn.getTime() - ahora.getTime()) / 60_000);
  if (quedan < 0) return RATOS;
  const caben = RATOS.filter((n) => n <= quedan);
  return caben.length ? caben : [5];
}

/** Mientras cuenta: qué significa el número que va escribiendo. */
export const guiaConteo = (cantidad: number, requerida: number): string => {
  const faltan = requerida - cantidad;
  return faltan <= 0 ? 'Alcanza. Regístralo y seguimos.' : `${faltan === 1 ? 'Falta 1' : `Faltan ${faltan}`}. Dímelo así y aviso a Gerencia.`;
};

/** Mientras marca los puntos. */
export const guiaPuntos = (hechos: number, total: number): string => (hechos >= total ? 'Eso es todo. Ya puedes cerrarla.' : total - hechos === 1 ? 'Bien. Falta uno.' : `Bien. Faltan ${total - hechos}.`);

/** Cuando no hay una tarea delante: saluda, y lo demás queda guardado en «Mi día». */
export function guiaLibre(s: Situacion, x: {avisadas: number; enOtra: string | null}): string {
  if (s.sinArea) return 'Aún no tienes un área. Pídele a Gerencia que elija cuál cubres y desde ahí te acompaño.';
  if (!s.enTurno) return s.hechas ? `Hoy hiciste ${s.hechas} ${s.hechas === 1 ? 'tarea' : 'tareas'}. Buen trabajo, descansa.` : `${s.saludo}, ${s.nombre}. Cuando empieces, marca tu turno y te digo por dónde ir.`;
  if (x.avisadas) return `Gracias por avisar, ${s.nombre}. Te digo apenas Gerencia conteste.`;
  if (x.enOtra) return `Aquí vas al día, ${s.nombre}. Te falta algo en ${x.enOtra}.`;
  return s.hechas ? `Gracias, ${s.nombre}. No tienes nada pendiente.` : `${s.saludo}, ${s.nombre}. ¿Qué\u00a0tal? Por ahora todo tranquilo.`;
}

/** Al terminar algo: lo celebra y dice qué viene. A quien lo pidió ya se le avisó. */
export const guiaLogro = (hechas: number, sigue: string | null, pide: string | null = null): string => `${pide ? `${pide} ya lo sabe` : hechas === 1 ? 'Es la primera de hoy' : `Van ${hechas} hoy`}. ${sigue ? `Sigue «${sigue}».` : 'Con eso quedas al día.'}`;
