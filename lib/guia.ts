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
  cambio: string | null;
  devuelta: boolean;
  pregunta: boolean;
  esMia: boolean;
  deOtro: boolean;
  tomadaPor: string | null;
  encargo: string | null;
}

/** El siguiente paso de la tarea que tiene en pantalla. */
export function guiaTarea(t: TareaGuiada, s: Situacion, ahora: Date): string {
  if (t.cambio) return 'Cambió algo. Mira qué es distinto antes de seguir.';
  if (t.devuelta) return 'Casi. Falta un detalle, abajo te digo cuál.';
  if (t.bloqueo) return 'Gerencia ya lo sabe. Si se arregla antes, cuéntamelo aquí.';
  if (t.deOtro) return `${t.tomadaPor?.split(' ')[0] ?? 'Alguien'} se encarga. Si la hiciste tú, dímelo.`;
  if (t.pregunta) return '¿Cómo vas? Un toque y sigo pendiente contigo.';
  if (t.vencida) return t.esMia ? 'Se pasó la hora, pero todavía cuenta. ¿La cerramos o pedimos ayuda?' : 'Esta se atrasó y nadie la tiene. ¿Me ayudas con ella?';
  if (!t.esMia) return t.encargo ? `${t.encargo} pensó en ti para esto. ¿Cuento contigo?` : s.hechas ? 'Sigue esta. ¿La tomas?' : `${s.saludo}, ${s.nombre}. Empecemos por aquí.`;
  const quedan = Math.ceil((t.venceEn.getTime() - ahora.getTime()) / 60_000);
  if (quedan <= PRISA_MIN) return `Quedan ${quedan} ${quedan === 1 ? 'minuto' : 'minutos'}. Vamos, que llegamos.`;
  if (t.evidencia === 'numero') return 'Cuenta con calma y escribe el número. Yo hago la resta.';
  if (t.evidencia === 'foto') return 'Cuando termines, tómale una foto y la cierro.';
  return t.puntos.length ? 'Vamos punto por punto. Marca cada uno al terminarlo.' : 'Cuando termines, márcala y te digo qué sigue.';
}

/** Mientras cuenta: qué significa el número que va escribiendo. */
export const guiaConteo = (cantidad: number, requerida: number): string => {
  const faltan = requerida - cantidad;
  return faltan <= 0 ? 'Alcanza. Regístralo y seguimos.' : `${faltan === 1 ? 'Falta 1' : `Faltan ${faltan}`}. Dímelo así y aviso a Gerencia.`;
};

/** Mientras marca los puntos. */
export const guiaPuntos = (hechos: number, total: number): string => (hechos >= total ? 'Eso es todo. Ya puedes cerrarla.' : total - hechos === 1 ? 'Bien. Falta uno.' : `Bien. Faltan ${total - hechos}.`);

/** Cuando no hay una tarea delante. */
export function guiaLibre(s: Situacion, x: {avisadas: number; sigue: {titulo: string; hora: string} | null; enOtra: string | null}): string {
  if (s.sinArea) return 'Pídele a Gerencia que elija cuál cubres. Desde ahí te llegarán sus tareas y te acompaño.';
  if (!s.enTurno) return s.hechas ? `Hoy hiciste ${s.hechas} ${s.hechas === 1 ? 'tarea' : 'tareas'}. Buen trabajo, descansa.` : 'Cuando empieces, marca tu turno y te digo por dónde ir.';
  if (x.enOtra) return `Aquí vas al día. Te falta algo en ${x.enOtra}.`;
  if (x.avisadas) return 'Gerencia está resolviendo lo que avisaste. Te digo apenas conteste.';
  if (x.sigue) return `Lo siguiente es «${x.sigue.titulo}», ${x.sigue.hora}. Yo te aviso.`;
  return s.hechas ? `Van ${s.hechas} hoy y nada pendiente. Buen trabajo.` : 'Cuando haya algo para ti, te aviso y lo hacemos.';
}

/** Al terminar algo: lo celebra y dice qué viene. */
export const guiaLogro = (hechas: number, sigue: string | null): string => `${hechas === 1 ? 'Es la primera de hoy' : `Van ${hechas} hoy`}. ${sigue ? `Sigue «${sigue}».` : 'Con eso quedas al día.'}`;
