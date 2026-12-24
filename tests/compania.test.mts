import assert from 'node:assert/strict';
import {test} from 'node:test';
import {compania, fraseDe, type LoQueVe} from '../lib/compania.ts';
import {masHoras} from './ayuda.mts';

const HOY = new Date('2026-07-08T15:00:00Z');
const tarea = (x: Partial<LoQueVe['eventos'][number]['luces'][number]> = {}) => ({estado: 'pendiente', activaEn: masHoras(HOY, -1), venceEn: masHoras(HOY, 5), quien: 'Pepe Ruiz', ...x});
const reserva = (x: Partial<LoQueVe['eventos'][number]> = {}) => ({id: 'r1', titulo: 'Boda Salas', estado: 'confirmada', inicio: masHoras(HOY, 6), fin: masHoras(HOY, 12), luces: [tarea(), tarea({estado: 'verificada'})], ...x});
const nada: LoQueVe = {ahora: HOY, zona: 'America/Guayaquil', eventos: [], ordenes: [], areas: [], personas: []};
const en = (ruta: string, x: Partial<LoQueVe>) => fraseDe(ruta, compania({...nada, ...x}));

test('en cada pantalla comenta lo que hay delante, y donde no sabe nada se calla', () => {
  assert.match(en('/panel', {eventos: [reserva()]})!, /«Boda Salas», .* Lleva 1 de 2 tareas listas\.$/);
  assert.match(en('/panel', {})!, /agenda está libre/);
  assert.match(en('/panel/ordenes', {ordenes: [reserva({luces: [tarea({quien: null})]}), reserva()]})!, /^1 orden todavía no tiene quién la haga/);
  assert.match(en('/panel/ordenes', {ordenes: [reserva({luces: [tarea({activaEn: masHoras(HOY, 3)})]})]})!, /No hay órdenes abiertas/, 'lo que aún no toca no cuenta');
  assert.match(en('/panel/calendario', {eventos: [reserva({estado: 'tentativa'})]})!, /1 reserva sin confirmar/);
  assert.equal(en('/panel/equipo', {areas: [{nombre: 'Audio', enTurno: [], luces: [1]}, {nombre: 'Patio', enTurno: [], luces: []}]}), 'Audio tiene tareas y nadie en turno.');
  assert.match(en('/panel/equipo', {personas: [{enTurno: true}, {enTurno: false}]})!, /^1 persona está en turno/);
  assert.equal(en('/panel/otra', {}), null);
});

test('en un expediente dice primero lo que lo frena', () => {
  const de = (x: Partial<LoQueVe['eventos'][number]>) => en('/panel/eventos/r1', {eventos: [reserva(x)]});
  assert.match(de({luces: [tarea({estado: 'bloqueada'}), tarea({venceEn: masHoras(HOY, -1)})]})!, /pidió ayuda/);
  assert.match(de({luces: [tarea({venceEn: masHoras(HOY, -1)})]})!, /Una tarea se atrasó\. Puedes pasarla a otra persona/);
  assert.equal(de({}), 'Falta 1 tarea y todas van a tiempo.');
  assert.match(de({luces: [tarea({estado: 'verificada'})]})!, /todo listo/);
  assert.match(de({estado: 'tentativa', luces: []})!, /anticipo/);
  assert.equal(en('/panel/eventos/otra', {eventos: [reserva()]}), null, 'una reserva que ya no está no se comenta');
  assert.match(en('/panel/eventos/r1/cambiar', {eventos: [reserva()]})!, /a quién afecta/);
});
