import {test} from 'node:test';
import assert from 'node:assert/strict';
import {guiaConteo, guiaLibre, guiaLogro, guiaPuntos, guiaTarea, type Situacion, type TareaGuiada} from '../lib/guia.ts';
import {HOY, masHoras} from './ayuda.mts';

const s: Situacion = {nombre: 'Pepe', saludo: 'Buenos días', enTurno: true, sinArea: false, hechas: 0};
const t = (x: Partial<TareaGuiada> = {}): TareaGuiada => ({evidencia: 'confirmacion', puntos: [], venceEn: masHoras(HOY, 3), vencida: false, bloqueo: null, cambio: null, devuelta: false, pregunta: false, esMia: false, deOtro: false, tomadaPor: null, encargo: null, ...x});

test('Torre dice el siguiente paso según lo que la persona tiene delante', () => {
  const dice = (x: Partial<TareaGuiada>, y: Partial<Situacion> = {}) => guiaTarea(t(x), {...s, ...y}, HOY);
  assert.equal(dice({}), 'Buenos días, Pepe. Empecemos por aquí.');
  assert.equal(dice({}, {hechas: 2}), 'Sigue esta. ¿La tomas?');
  assert.equal(dice({encargo: 'Gabriel'}), 'Gabriel pensó en ti para esto. ¿Cuento contigo?');
  assert.match(dice({esMia: true, evidencia: 'numero'}), /Yo hago la resta/);
  assert.match(dice({esMia: true, evidencia: 'foto'}), /foto/);
  assert.match(dice({esMia: true, puntos: ['Baños']}), /punto por punto/);
  assert.equal(dice({esMia: true, venceEn: masHoras(HOY, 0.2)}), 'Quedan 12 minutos. Vamos, que llegamos.');
  assert.match(dice({esMia: true, vencida: true, pregunta: true}), /¿Cómo vas\?/, 'si está esperando respuesta, eso va primero');
});

test('acompaña mientras cuenta y marca, y al terminar dice qué viene', () => {
  assert.equal(guiaConteo(120, 150), 'Faltan 30. Dímelo así y aviso a Gerencia.');
  assert.equal(guiaConteo(150, 150), 'Alcanza. Regístralo y seguimos.');
  assert.deepEqual([guiaPuntos(1, 3), guiaPuntos(2, 3), guiaPuntos(3, 3)], ['Bien. Faltan 2.', 'Bien. Falta uno.', 'Eso es todo. Ya puedes cerrarla.']);
  assert.equal(guiaLogro(1, 'Contar platos'), 'Es la primera de hoy. Sigue «Contar platos».');
  assert.equal(guiaLogro(4, null), 'Van 4 hoy. Con eso quedas al día.');
  const libre = (y: Partial<Situacion>, x = {}) => guiaLibre({...s, ...y}, {avisadas: 0, sigue: null, enOtra: null, ...x});
  assert.match(libre({enTurno: false}), /marca tu turno/);
  assert.equal(libre({enTurno: false, hechas: 5}), 'Hoy hiciste 5 tareas. Buen trabajo, descansa.');
  assert.equal(libre({}, {enOtra: 'Lavandería'}), 'Aquí vas al día. Te falta algo en Lavandería.');
});

test('es una aliada: ninguna frase reclama ni culpa', () => {
  const casos = [{}, {vencida: true}, {vencida: true, esMia: true}, {devuelta: true}, {bloqueo: 'Falta'}, {cambio: 'x'}, {pregunta: true, esMia: true}, {deOtro: true, tomadaPor: 'Ana Lema'}];
  for (const c of casos) assert.doesNotMatch(guiaTarea(t(c), s, HOY), /incumpl|fallaste|culpa|debiste|no hiciste|multa/i);
});
