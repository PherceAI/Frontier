import type {EstadoOperacion} from './db/schema.ts';
import type {Nivel} from '../nucleo/semaforo.ts';
import {dinero} from './dinero.ts';

// En qué va un evento y qué toca hacer ahora. Una sola respuesta: la pantalla muestra una frase y un botón.

interface Evento {
  estado: EstadoOperacion;
  vencida: boolean;
  /** El cliente aceptó lo que dice ahora mismo. */
  aceptada: boolean;
  fin: Date;
  totalCentavos: number;
  pagadoCentavos: number;
}

/** Dos o tres palabras para el cuaderno. */
export function estadoDe(e: Evento, ahora: Date): {texto: string; nivel: Nivel | null} {
  if (e.estado === 'cancelada') return {texto: 'Cancelado', nivel: null};
  if (e.vencida) return {texto: 'Se venció', nivel: null};
  if (e.estado === 'tentativa') return {texto: e.aceptada ? 'Aceptó, falta el anticipo' : 'Sin confirmar', nivel: 'amarillo'};
  const debe = e.totalCentavos - e.pagadoCentavos;
  if (debe > 0) return {texto: `Debe ${dinero(debe)}`, nivel: ahora >= e.fin ? 'naranja' : null};
  return {texto: e.totalCentavos ? 'Pagado' : 'Sin precio', nivel: e.totalCentavos ? 'verde' : null};
}

export type Paso = 'precio' | 'enviar' | 'pago' | 'orden';

export function sigueDe(e: Evento & {anticipoCentavos: number; /** Aceptó una versión que después cambió. */ cambioDespues: boolean; empezo: boolean}, apartadoHasta: string | null): {dice: string; porque?: string; paso: Paso | null} {
  if (e.estado === 'cancelada') return {dice: 'Este evento se canceló.', paso: null};
  if (e.estado === 'cerrada') return {dice: 'Este evento ya terminó.', paso: null};
  const debe = e.totalCentavos - e.pagadoCentavos;
  const anticipo = e.anticipoCentavos - e.pagadoCentavos;
  if (e.vencida) return {dice: 'Se venció y el lugar quedó libre.', porque: 'Si el cliente paga, regístralo: se vuelve a apartar si nadie más lo tomó.', paso: e.totalCentavos ? 'pago' : null};
  if (e.estado === 'tentativa') {
    if (!e.totalCentavos) return {dice: 'Falta ponerle precio.', porque: 'Sin precio no se puede enviar ni cobrar.', paso: 'precio'};
    const hasta = apartadoHasta ? `Está apartado hasta ${apartadoHasta}.` : undefined;
    return e.aceptada ? {dice: `Aceptó. Falta el anticipo: ${dinero(Math.max(0, anticipo))}.`, porque: hasta, paso: 'pago'} : {dice: 'Mándale la cotización al cliente.', porque: hasta, paso: 'enviar'};
  }
  if (e.cambioDespues && !e.empezo) return {dice: 'Cambió después de que el cliente aceptó.', porque: 'Mándale la nueva para que la vea.', paso: 'enviar'};
  if (debe > 0) return {dice: `Confirmado. Falta cobrar ${dinero(debe)}.`, paso: 'pago'};
  return {dice: e.totalCentavos ? 'Confirmado y pagado.' : 'Confirmado.', paso: 'orden'};
}
