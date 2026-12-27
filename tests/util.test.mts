import {test} from 'node:test';
import assert from 'node:assert/strict';
import {aCentavos, dinero} from '../lib/dinero.ts';
import {aUtc, cuando, faltan, horario} from '../lib/fechas.ts';
import {cuantoHay} from '../lib/textos.ts';
import {HOY, INICIO, FIN, masHoras} from './ayuda.mts';

const EC = 'America/Guayaquil';

test('el dinero se entiende con coma o con punto', () => {
  const casos: [string, number][] = [['1200', 120000], ['1.200', 120000], ['1,200.50', 120050], ['1.200,50', 120050], ['$ 80,5', 8050], ['0', 0]];
  for (const [texto, centavos] of casos) assert.equal(aCentavos(texto), centavos, texto);
  for (const malo of ['', 'abc', '-5', '1.2.3,4,5']) assert.equal(aCentavos(malo), null, malo);
  assert.equal(dinero(120050), '$1.200,50');
  assert.equal(dinero(120000), '$1.200');
});

test('la hora local se convierte según la zona de la empresa', () => {
  assert.deepEqual(aUtc('2026-12-18', '18:00', EC), INICIO);
  assert.deepEqual(aUtc('2026-07-01', '09:00', 'Europe/Madrid'), new Date('2026-07-01T07:00:00Z'));
  assert.deepEqual(aUtc('2026-12-01', '09:00', 'Europe/Madrid'), new Date('2026-12-01T08:00:00Z'));
  assert.equal(aUtc('2026-13-40', '18:00', EC), null);
  assert.equal(aUtc('2026-02-30', '18:00', EC), null);
  assert.equal(aUtc('', '', EC), null);
});

test('las fechas se leen como las diría una persona', () => {
  assert.equal(cuando(masHoras(HOY, 2), HOY, EC), 'hoy, 12:00');
  assert.equal(cuando(masHoras(HOY, 24), HOY, EC), 'mañana, 10:00');
  assert.equal(cuando(INICIO, HOY, EC), 'vie 18 dic, 18:00');
  assert.equal(horario(INICIO, FIN, EC), '18:00 a 22:00');
  assert.equal(faltan(masHoras(HOY, 70), HOY), 'en 2 días y 22 h');
  assert.equal(faltan(masHoras(HOY, 5), HOY), 'en 5 h');
  assert.equal(faltan(masHoras(HOY, 0.5), HOY), 'en 30 min');
  assert.equal(faltan(masHoras(HOY, 1.9), HOY), 'en 1 h 54 min', 'cerca del momento, los minutos importan');
  assert.equal(faltan(masHoras(HOY, -3), HOY), 'hace 3 h');
});

test('el botón que guarda la lista dice cuánto hay y si algo no puede esperar', () => {
  assert.deepEqual([cuantoHay(0, 0), cuantoHay(1, 0), cuantoHay(1, 1), cuantoHay(3, 3), cuantoHay(3, 1)], ['En qué me fijé', '1 pendiente', '1 pendiente urgente', '3 pendientes urgentes', '3 pendientes, 1 urgente']);
});
