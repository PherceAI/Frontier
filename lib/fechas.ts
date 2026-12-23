// Fechas en la zona horaria de la empresa. Funciona igual en el servidor y en el navegador.

const HORA = 3_600_000;
const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

function partes(d: Date, zona: string) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: zona, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
    }).formatToParts(d).map((x) => [x.type, x.value]),
  );
  return {fecha: `${p.year}-${p.month}-${p.day}`, hora: `${p.hour}:${p.minute}`};
}

export const fechaLocal = (d: Date, zona: string) => partes(d, zona).fecha;
export const horaLocal = (d: Date, zona: string) => partes(d, zona).hora;

/** Fecha y hora de pared en una zona → instante real. Null si la fecha no existe. */
export function aUtc(fecha: string, hora: string, zona: string): Date | null {
  const base = Date.parse(`${fecha}T${hora}:00Z`);
  if (!/^\d{4}-\d\d-\d\d$/.test(fecha) || !/^\d\d:\d\d$/.test(hora) || Number.isNaN(base)) return null;
  if (new Date(base).toISOString().slice(0, 10) !== fecha) return null;
  const desfase = (ms: number) => {
    const p = partes(new Date(ms), zona);
    return Date.parse(`${p.fecha}T${p.hora}:00Z`) - ms;
  };
  // Dos pasadas: la primera aproxima y la segunda corrige cerca de un cambio de horario.
  return new Date(base - desfase(base - desfase(base)));
}

export const sumarDias = (fecha: string, n: number) => new Date(Date.parse(`${fecha}T00:00:00Z`) + n * 24 * HORA).toISOString().slice(0, 10);
export const diaSemana = (fecha: string) => new Date(`${fecha}T00:00:00Z`).getUTCDay();

export function diaCorto(fecha: string): string {
  const [, m, d] = fecha.split('-').map(Number);
  return `${DIAS[diaSemana(fecha)]} ${d} ${MESES[m - 1]}`;
}

export function dia(d: Date, ahora: Date, zona: string): string {
  const f = fechaLocal(d, zona);
  const hoy = fechaLocal(ahora, zona);
  if (f === hoy) return 'hoy';
  if (f === sumarDias(hoy, 1)) return 'mañana';
  if (f === sumarDias(hoy, -1)) return 'ayer';
  return diaCorto(f);
}

export const cuando = (d: Date, ahora: Date, zona: string) => `${dia(d, ahora, zona)}, ${horaLocal(d, zona)}`;
export const horario = (a: Date, b: Date, zona: string) => `${horaLocal(a, zona)} a ${horaLocal(b, zona)}`;

/** Una estadía dura días; una fiesta que pasa de medianoche, no. */
export const variosDias = (a: Date, b: Date) => b.getTime() - a.getTime() > 20 * HORA;
/** «mañana, 14:00 a 18:00», o «mañana, 14:00 a sáb 26 dic, 11:00» si dura varios días. */
export const lapso = (a: Date, b: Date, ahora: Date, zona: string) => (variosDias(a, b) ? `${cuando(a, ahora, zona)} a ${cuando(b, ahora, zona)}` : `${dia(a, ahora, zona)}, ${horario(a, b, zona)}`);

export function faltan(d: Date, ahora: Date): string {
  const ms = d.getTime() - ahora.getTime();
  const min = Math.round(Math.abs(ms) / 60_000);
  const h = Math.floor(min / 60);
  const dias = Math.floor(h / 24);
  const texto = min < 60 ? `${min} min` : h < 3 && min % 60 ? `${h} h ${min % 60} min` : h < 24 ? `${h} h` : `${dias} ${dias === 1 ? 'día' : 'días'}${h % 24 ? ` y ${h % 24} h` : ''}`;
  return `${ms < 0 ? 'hace' : 'en'} ${texto}`;
}

export function partesDia(d: Date, zona: string) {
  const f = fechaLocal(d, zona);
  return {semana: DIAS[diaSemana(f)], numero: Number(f.slice(8))};
}

export const fechaLarga = (d: Date, zona: string) => new Intl.DateTimeFormat('es-EC', {timeZone: zona, weekday: 'long', day: 'numeric', month: 'long'}).format(d).replace(',', '');

export function saludo(d: Date, zona: string) {
  const h = Number(horaLocal(d, zona).slice(0, 2));
  return h >= 5 && h < 12 ? 'Buenos días' : h >= 12 && h < 19 ? 'Buenas tardes' : 'Buenas noches';
}
