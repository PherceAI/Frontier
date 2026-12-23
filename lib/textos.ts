import type {EstadoOperacion, EstadoTarea} from './db/schema.ts';
import {enumerar} from './cambios.ts';
import {dinero} from './dinero.ts';

export const ESTADO_OPERACION: Record<EstadoOperacion, string> = {
  borrador: 'Borrador', tentativa: 'Sin confirmar', confirmada: 'Confirmado', en_ejecucion: 'En curso', por_liquidar: 'Por liquidar',
  cerrada: 'Cerrado', expirada: 'Reserva vencida', cancelada: 'Cancelado',
};

export const ESTADO_TAREA: Record<EstadoTarea, string> = {
  pendiente: 'Pendiente', en_proceso: 'En proceso', bloqueada: 'Bloqueada', reconfirmar: 'Por reconfirmar', verificada: 'Verificada', cancelada: 'Cancelada',
};

const entre = (s: unknown) => (s ? `: ${String(s)}` : '');

/** La bitácora en palabras: «Pepe Ruiz contó 120 de 150 en «Contar vasos»: faltan 30». */
export function hecho(accion: string, d: Record<string, any>): string {
  switch (accion) {
    case 'reserva_creada': return d.recursos?.length ? `reservó ${d.recursos.join(' y ')}` : 'registró la reserva';
    case 'reserva_expirada': return 'liberó la reserva porque nadie la confirmó a tiempo';
    case 'reserva_reabierta': return 'reabrió la reserva vencida';
    case 'pago_registrado': return `registró un pago de ${dinero(d.montoCentavos)}${d.referencia ? ` (${d.referencia})` : ''}`;
    case 'operacion_confirmada': return `confirmó ${d.via === 'excepcion' ? 'por excepción' : 'con anticipo'}; se crearon ${d.tareas} tareas`;
    case 'operacion_cancelada': return `canceló${entre(d.motivo)}`;
    case 'excepcion_solicitada': return `pidió una excepción${entre(d.motivo)}`;
    case 'excepcion_aprobada': return `aprobó la excepción${entre(d.motivo)}`;
    case 'excepcion_rechazada': return 'rechazó la excepción';
    case 'tarea_tomada': return `empezó «${d.titulo}»`;
    case 'tarea_verificada': return `terminó «${d.titulo}»${d.contado !== undefined ? `, contó ${d.contado}` : ''}${d.foto ? ', con foto' : ''}`;
    case 'tarea_bloqueada': return d.faltante ? `contó ${d.contado} de ${d.requerido} en «${d.titulo}»: faltan ${d.faltante}` : `pidió ayuda en «${d.titulo}»${entre(d.motivo)}`;
    case 'tarea_destrabada': return `respondió en «${d.titulo}»${entre(d.solucion)}`;
    case 'version_publicada': return `publicó la versión ${d.version}. ${(d.cambios ?? []).join('. ')}${d.motivo ? `. Motivo: ${d.motivo}` : ''}${d.revisan?.length ? `. Vuelve a revisar: ${d.revisan.join(', ')}` : ''}`;
    case 'aviso_enviado': return `avisó a ${enumerar(d.a ?? [], 4)}${entre(d.titulo)}`;
    case 'operacion_empezo': return 'marcó que empezó';
    case 'operacion_termino': return 'marcó que terminó. Queda por liquidar';
    default: return accion.replaceAll('_', ' ');
  }
}
