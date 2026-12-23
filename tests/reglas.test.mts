import {test} from 'node:test';
import assert from 'node:assert/strict';
import {explotar, type EntradaReglas} from '../nucleo/reglas.ts';
import {hotelEventos} from '../rubros/hotel-eventos.ts';
import {FIN, HOY, INICIO, masHoras} from './ayuda.mts';

const base: EntradaReglas = {
  titulo: 'Congreso Andino', cliente: 'Municipio', inicio: INICIO, fin: FIN, cantidad: 150, recursos: ['Salón Cóndor'],
  montaje: 'Auditorio', items: [{descripcion: 'Micrófono inalámbrico', cantidad: 2, categoria: 'audio'}], via: 'anticipo',
};
const correr = (cambios: Partial<EntradaReglas> = {}, ahora = HOY) => explotar({...base, ...cambios}, hotelEventos.reglas, ahora);
const claves = (t: {clave: string}[]) => t.map((x) => x.clave).sort();

test('150 personas con micrófono: menaje a T-72h, pilas a T-24h y prueba de sonido a T-3h', () => {
  const t = correr();
  assert.deepEqual(claves(t), [
    'audio.pilas', 'audio.prueba', 'menaje.cubiertos', 'menaje.platos', 'menaje.sillas', 'menaje.vasos', 'salon.cliente', 'salon.limpieza', 'salon.montaje',
  ]);
  const vasos = t.find((x) => x.clave === 'menaje.vasos')!;
  assert.equal(vasos.cantidadRequerida, 150);
  assert.deepEqual([vasos.activaEn, vasos.venceEn, vasos.margenCorto], [masHoras(INICIO, -72), masHoras(INICIO, -48), false]);
  assert.match(vasos.detalle!, /Se necesitan 150 vasos/);
  assert.deepEqual(t.find((x) => x.clave === 'audio.pilas')!.activaEn, masHoras(INICIO, -24));
  const prueba = t.find((x) => x.clave === 'audio.prueba')!;
  assert.deepEqual(prueba.activaEn, masHoras(INICIO, -3));
  assert.equal(prueba.titulo, 'Prueba de sonido en Salón Cóndor');
  assert.match(prueba.detalle!, /2 × Micrófono inalámbrico/);
});

test('sin audio y con pocas personas no se crean esas tareas', () => {
  assert.deepEqual(claves(correr({items: [], cantidad: 10})), ['salon.cliente', 'salon.limpieza', 'salon.montaje']);
});

test('la excepción agrega facturación y cobro después del evento', () => {
  const cobro = correr({via: 'excepcion'}).find((x) => x.clave === 'pago-posterior.cobro')!;
  assert.deepEqual([cobro.activaEn, cobro.titulo], [masHoras(FIN, 24), 'Dar seguimiento al pago de Municipio']);
});

test('confirmado tarde: las tareas se activan ya, con margen corto y sin vencer en el pasado', () => {
  const ahora = masHoras(INICIO, -30);
  const vasos = correr({}, ahora).find((x) => x.clave === 'menaje.vasos')!;
  assert.deepEqual([vasos.activaEn, vasos.venceEn, vasos.margenCorto], [ahora, masHoras(ahora, 2), true]);
  const ultimaHora = correr({}, masHoras(INICIO, -1)).find((x) => x.clave === 'menaje.vasos')!;
  assert.deepEqual(ultimaHora.venceEn, INICIO, 'nunca vence después de que empieza el evento');
});

test('sin montaje definido el texto sigue siendo legible', () => {
  assert.equal(correr({montaje: null}).find((x) => x.clave === 'salon.montaje')!.detalle, 'Montaje por definir para 150 personas.');
});

test('lo crítico se comprueba: ninguna tarea crítica del hotel se cierra con un solo toque', () => {
  const sueltas = hotelEventos.reglas.flatMap((r) => r.tareas).filter((t) => (t.critica || t.area === 'limpieza') && t.evidencia === 'confirmacion' && !t.puntos?.length);
  assert.deepEqual(sueltas.map((t) => t.titulo), []);
});

test('ningún plazo cae de madrugada: pasa a la mañana si queda margen, o a la tarde anterior', () => {
  const zona = 'America/Guayaquil';
  const vence = (inicio: string, clave: string) => {
    const desde = new Date(inicio);
    const t = explotar({...base, inicio: desde, fin: new Date(desde.getTime() + 4 * 3_600_000)}, hotelEventos.reglas, HOY, zona).find((x) => x.clave === clave)!;
    return t.venceEn.toLocaleString('es-EC', {timeZone: zona, day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false});
  };
  assert.equal(vence('2026-12-18T18:00:00-05:00', 'audio.pilas'), '18, 09:00', 'tocaba a las 06:00 del mismo día');
  assert.equal(vence('2026-12-18T10:00:00-05:00', 'audio.pilas'), '17, 20:00', 'tocaba a las 22:00; a las 09:00 sería tarde');
  assert.equal(vence('2026-12-18T08:00:00-05:00', 'salon.montaje'), '18, 07:00', 'lo que se hace justo antes del evento no se mueve');
  assert.equal(vence('2026-12-18T14:00:00-05:00', 'menaje.vasos'), '16, 14:00', 'de día no se toca');
});
