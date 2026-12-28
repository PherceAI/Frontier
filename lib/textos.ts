import type {EstadoOperacion, EstadoTarea} from './db/schema.ts';
import {enumerar} from './cambios.ts';
import {dinero} from './dinero.ts';
import {faltan} from './fechas.ts';

export const ESTADO_OPERACION: Record<EstadoOperacion, string> = {
  borrador: 'Borrador', tentativa: 'Sin confirmar', confirmada: 'Confirmado', en_ejecucion: 'En curso', por_liquidar: 'Por liquidar',
  cerrada: 'Cerrado', expirada: 'Reserva vencida', cancelada: 'Cancelado',
};

export const ESTADO_TAREA: Record<EstadoTarea, string> = {
  pendiente: 'Pendiente', en_proceso: 'En marcha', bloqueada: 'Bloqueada', reconfirmar: 'Por reconfirmar', verificada: 'Lista', cancelada: 'Cancelada',
};

/** Quién responde por una tarea abierta y cuándo dio señales de vida. */
export function quienLleva(t: {quien: string | null; confirmada: boolean; respuestaEn: Date | null}, ahora: Date): string {
  if (!t.quien) return 'Nadie se ha hecho cargo';
  if (!t.confirmada) return `${t.quien} aún no confirma`;
  if (!t.respuestaEn) return `A cargo de ${t.quien}`;
  return `${t.quien}, respondió ${ahora.getTime() - t.respuestaEn.getTime() < 60_000 ? 'ahora' : faltan(t.respuestaEn, ahora)}`;
}

const entre = (s: unknown) => (s ? `: ${String(s)}` : '');

/** La bitácora en palabras: «Pepe Ruiz contó 120 de 150 en «Contar vasos»: faltan 30». */
export function hecho(accion: string, d: Record<string, any>): string {
  switch (accion) {
    case 'reserva_creada': return d.recursos?.length ? `reservó ${d.recursos.join(' y ')}` : 'registró la reserva';
    case 'reserva_expirada': return 'liberó la reserva porque nadie la confirmó a tiempo';
    case 'reserva_reabierta': return 'reabrió la reserva vencida';
    case 'pago_registrado': return `registró un pago de ${dinero(d.montoCentavos)}${d.referencia ? ` (${d.referencia})` : ''}`;
    case 'pago_anulado': return `anuló un pago de ${dinero(d.montoCentavos)}`;
    case 'cotizacion_aceptada': return `aceptó la cotización${d.version > 1 ? `, versión ${d.version}` : ''}`;
    case 'responsable_cambiado': return `dejó a cargo a ${d.nombre}`;
    case 'carta_agregada': return `agregó «${d.nombre}» a la lista de precios`;
    case 'carta_cambiada': return `cambió «${d.nombre}» en la lista de precios`;
    case 'carta_quitada': return `quitó «${d.nombre}» de la lista de precios`;
    case 'operacion_confirmada': return `confirmó ${d.via === 'excepcion' ? 'por excepción' : 'con anticipo'}; se crearon ${d.tareas} tareas`;
    case 'operacion_cancelada': return `canceló${entre(d.motivo)}`;
    case 'excepcion_solicitada': return `pidió una excepción${entre(d.motivo)}`;
    case 'excepcion_aprobada': return `aprobó la excepción${entre(d.motivo)}`;
    case 'excepcion_rechazada': return 'rechazó la excepción';
    case 'tarea_tomada': return `dijo que va por «${d.titulo}»`;
    case 'tarea_pasada': return `no puede con «${d.titulo}»${d.a ? ` y propuso a ${d.a}` : ''}`;
    case 'tarea_callada': return `no encontró a ${d.a} para «${d.titulo}»`;
    case 'tarea_sin_quien': return `pidió a Gerencia que decida quién va por «${d.titulo}»`;
    case 'tarea_reclamada': return `avisó que no ha llegado «${d.titulo}»`;
    case 'pedido_recibido': return `recibió «${d.titulo}»`;
    case 'tarea_asignada': return `le encargó «${d.titulo}» a ${d.a}`;
    case 'tarea_sigue': return `dijo que sigue con «${d.titulo}»`;
    case 'tarea_relevo': return `salió de turno y dejó «${d.titulo}» al relevo${entre(d.nota)}`;
    case 'tarea_revisada': return `revisó la foto de «${d.titulo}» y está bien`;
    case 'tarea_devuelta': return `pidió corregir «${d.titulo}»${entre(d.motivo)}`;
    case 'ayuda_atendida': return `está viendo «${d.titulo}»${entre(d.motivo)}`;
    case 'tarea_verificada': return `terminó «${d.titulo}»${d.contado !== undefined ? `, contó ${d.contado}` : ''}${d.foto ? ', con foto' : ''}`;
    case 'tarea_bloqueada': return d.faltante ? `contó ${d.contado} de ${d.requerido} en «${d.titulo}»: faltan ${d.faltante}` : `pidió ayuda en «${d.titulo}»${entre(d.motivo)}`;
    case 'tarea_destrabada': return `respondió en «${d.titulo}»${entre(d.solucion)}`;
    case 'encargo_creado': return d.rutina ? `puso la rutina «${d.titulo}» en ${d.area}` : `pidió «${d.titulo}» a ${d.area}${d.urgente ? ', urgente' : ''}`;
    case 'encargo_retirado': return `retiró «${d.titulo}»`;
    case 'rutina_creada': return `creó la rutina «${d.titulo}» para ${d.area}`;
    case 'rutina_cambiada': return `cambió la rutina «${d.titulo}»`;
    case 'rutina_pausada': return `pausó la rutina «${d.titulo}»`;
    case 'rutina_reanudada': return `reanudó la rutina «${d.titulo}»`;
    case 'piloto_encendido': return 'encendió el piloto automático';
    case 'piloto_apagado': return 'apagó el piloto automático';
    case 'turno_iniciado': return 'empezó su turno';
    case 'turno_terminado': return 'terminó su turno';
    case 'turno_olvidado': return 'cerró un turno que quedó abierto';
    case 'app_mandada': return `usó «${d.que}» en ${d.app}: ${String(d.dice ?? '').replace(/^Listo\. /, '')}`;
    case 'version_publicada': return `publicó la versión ${d.version}. ${(d.cambios ?? []).join('. ')}${d.motivo ? `. Motivo: ${d.motivo}` : ''}${d.revisan?.length ? `. Vuelve a revisar: ${d.revisan.join(', ')}` : ''}`;
    case 'aviso_enviado': return `avisó a ${enumerar(d.a ?? [], 4)}${entre(d.titulo)}`;
    case 'operacion_empezo': return 'marcó que empezó';
    case 'operacion_termino': return 'marcó que terminó. Queda por liquidar';
    case 'empleado_creado': return `sumó a ${d.nombre} al equipo`;
    case 'empleado_de_baja': return `quitó a ${d.nombre} del equipo`;
    case 'empleado_reactivado': return `devolvió a ${d.nombre} al equipo`;
    case 'perfil_cambiado': return `cambió lo que hace ${d.nombre}`;
    case 'areas_cambiadas': return `puso a ${d.nombre} en ${enumerar(d.areas ?? [], 4)}`;
    case 'clave_creada': return 'creó su clave';
    case 'recurso_agregado': return `agregó «${d.nombre}»`;
    case 'recurso_cambiado': return d.antes === d.nombre ? `cambió «${d.nombre}»` : `cambió «${d.antes}» por «${d.nombre}»`;
    case 'recurso_quitado': return `quitó «${d.nombre}»`;
    default: return accion.replaceAll('_', ' ');
  }
}

/** Qué cambia allá cada botón. Con uno solo basta la frase; con varios se dice de cuál se habla. Se respeta tal como la escribió esa aplicación: puede empezar con un nombre. */
export function loQueCambia(acciones: {texto: string; explica: string | null}[]): string[] {
  const con = acciones.filter((x) => x.explica);
  return con.map((x) => (acciones.length > 1 ? `«${x.texto}»: ${x.explica}` : x.explica!));
}

/** Lo que está guardado, en pocas palabras: cuánto es y si algo no puede esperar. */
export function cuantoHay(pendientes: number, urgentes: number): string {
  if (!pendientes) return 'En qué me fijé';
  const s = (n: number) => (n === 1 ? '' : 's');
  const hay = `${pendientes} pendiente${s(pendientes)}`;
  if (!urgentes) return hay;
  return urgentes === pendientes ? `${hay} urgente${s(urgentes)}` : `${hay}, ${urgentes} urgente${s(urgentes)}`;
}

/** La letra que se lee encima de un color «#rrggbb»: blanca, o negra si el color es claro. */
export const sobre = (color: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => (parseInt(color.slice(i, i + 2), 16) / 255) ** 2.2);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.25 ? '#171717' : '#ffffff';
};
