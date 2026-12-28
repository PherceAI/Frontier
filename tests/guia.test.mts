import {test} from 'node:test';
import assert from 'node:assert/strict';
import {guiaConteo, guiaLibre, guiaLogro, guiaPuntos, guiaTarea, ratos, type Situacion, type TareaGuiada} from '../lib/guia.ts';
import {HOY, masHoras} from './ayuda.mts';

const s: Situacion = {nombre: 'Pepe', saludo: 'Buenos días', enTurno: true, sinArea: false, hechas: 0};
const t = (x: Partial<TareaGuiada> = {}): TareaGuiada => ({evidencia: 'confirmacion', puntos: [], venceEn: masHoras(HOY, 3), vencida: false, bloqueo: null, sinQuien: false, cambio: null, devuelta: false, pregunta: false, esMia: false, deOtro: false, tomadaPor: null, confirmada: false, preguntando: null, promete: null, pide: null, encargo: null, viene: null, ...x});

test('Torre dice el siguiente paso según lo que la persona tiene delante', () => {
  const dice = (x: Partial<TareaGuiada>, y: Partial<Situacion> = {}) => guiaTarea(t(x), {...s, ...y}, HOY);
  assert.equal(dice({}), 'Buenos días, Pepe. Empecemos por aquí.');
  assert.equal(dice({}, {hechas: 2}), 'Sigue esta. ¿Vas tú?');
  assert.equal(dice({encargo: 'Gabriel'}), 'Gabriel, de Gerencia, te necesita en esto. ¿Vas?');
  assert.match(dice({esMia: true, evidencia: 'numero'}), /Yo hago la resta/);
  assert.match(dice({esMia: true, evidencia: 'foto'}), /foto/);
  assert.match(dice({esMia: true, puntos: ['Baños']}), /punto por punto/);
  assert.equal(dice({esMia: true, venceEn: masHoras(HOY, 0.2)}), 'Quedan 12 minutos. Vamos, que llegamos.');
  assert.match(dice({esMia: true, vencida: true, pregunta: true}), /¿Cómo vas\?/, 'si está esperando respuesta, eso va primero');
});

test('cuando se coordinan, dice quién lo necesita y por qué se lo pregunta a esta persona', () => {
  const dice = (x: Partial<TareaGuiada>) => guiaTarea(t({pide: 'Carla', ...x}), s, HOY);
  assert.equal(dice({}), 'Carla necesita esto. ¿Vas tú?');
  assert.equal(dice({viene: {que: 'pasada', quien: 'Pepe', aMi: false}}), 'Pepe no puede. ¿Vas tú?');
  assert.equal(dice({viene: {que: 'pasada', quien: 'Pepe', aMi: true}}), 'Pepe no puede y pensó en ti. ¿Vas?');
  assert.equal(dice({viene: {que: 'callada', quien: 'Pepe', aMi: false}}), 'No encuentro a Pepe. ¿Puedes ir tú?');
  assert.equal(dice({viene: {que: 'reclamada', quien: 'Carla', aMi: false}}), 'Carla dice que no ha llegado. ¿Vas a ver?');
  assert.equal(dice({esMia: true}), 'Carla ya sabe que vas tú.');
  assert.equal(dice({esMia: true, promete: '15:20'}), 'Perfecto. A las 15:20 te pregunto. Carla ya lo sabe.');
  assert.equal(dice({esMia: true, pregunta: true}), '¿Ya está? Carla está pendiente.');
  assert.equal(dice({esMia: true, preguntando: 'Nelly'}), 'Le pregunté a Nelly. Hasta que diga que sí, sigue contigo.', 'decir que no puede no la libera');
  assert.equal(dice({sinQuien: true, bloqueo: 'Nadie puede ahora'}), 'Nadie puede en este momento. Gerencia decide quién va.');
  assert.equal(guiaLogro(2, null, 'Carla'), 'Carla ya lo sabe. Con eso quedas al día.');
});

test('«en un rato» solo ofrece lo que cabe en el plazo', () => {
  assert.deepEqual(ratos(masHoras(HOY, 1), HOY), [10, 20, 30]);
  assert.deepEqual(ratos(masHoras(HOY, 0.4), HOY), [10, 20]);
  assert.deepEqual(ratos(masHoras(HOY, 0.05), HOY), [5]);
  assert.deepEqual(ratos(masHoras(HOY, -1), HOY), [10, 20, 30], 'ya se pasó: lo que diga sirve');
});

test('acompaña mientras cuenta y marca, y al terminar dice qué viene', () => {
  assert.equal(guiaConteo(120, 150), 'Faltan 30. Dímelo así y aviso a Gerencia.');
  assert.equal(guiaConteo(150, 150), 'Alcanza. Regístralo y seguimos.');
  assert.deepEqual([guiaPuntos(1, 3), guiaPuntos(2, 3), guiaPuntos(3, 3)], ['Bien. Faltan 2.', 'Bien. Falta uno.', 'Eso es todo. Ya puedes cerrarla.']);
  assert.equal(guiaLogro(1, 'Contar platos'), 'Es la primera de hoy. Sigue «Contar platos».');
  assert.equal(guiaLogro(4, null), 'Van 4 hoy. Con eso quedas al día.');
  const libre = (y: Partial<Situacion>, x = {}) => guiaLibre({...s, ...y}, {avisadas: 0, enOtra: null, ...x});
  assert.match(libre({enTurno: false}), /marca tu turno/);
  assert.equal(libre({enTurno: false, hechas: 5}), 'Hoy hiciste 5 tareas. Buen trabajo, descansa.');
  assert.equal(libre({}, {enOtra: 'Lavandería'}), 'Aquí vas al día, Pepe. Te falta algo en Lavandería.');
  assert.equal(libre({}), 'Buenos días, Pepe. ¿Qué\u00a0tal? Por ahora todo tranquilo.', 'sin nada que hacer, saluda');
});

test('es una aliada: ninguna frase reclama ni culpa', () => {
  const casos = [{}, {vencida: true}, {vencida: true, esMia: true}, {devuelta: true}, {bloqueo: 'Falta'}, {cambio: 'x'}, {pregunta: true, esMia: true}, {deOtro: true, tomadaPor: 'Ana Lema'}];
  for (const c of casos) assert.doesNotMatch(guiaTarea(t(c), s, HOY), /incumpl|fallaste|culpa|debiste|no hiciste|multa/i);
});
