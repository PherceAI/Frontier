import {test} from 'node:test';
import assert from 'node:assert/strict';
import {eq} from 'drizzle-orm';
import {tareas} from '../lib/db/schema.ts';
import {registrarPago} from '../nucleo/confirmacion.ts';
import {etapaDe} from '../nucleo/etapas.ts';
import {cadena, mando} from '../nucleo/mando.ts';
import {explotar} from '../nucleo/reglas.ts';
import {reservar} from '../nucleo/reservas.ts';
import {cerrar} from '../nucleo/tareas.ts';
import {publicarVersion} from '../nucleo/versiones.ts';
import {ferreteria} from '../rubros/ferreteria.ts';
import {hotelEventos} from '../rubros/hotel-eventos.ts';
import {en, evento, FIN, HOY, INICIO, masHoras, montar} from './ayuda.mts';

const SALIDA = masHoras(INICIO, 72);
const grupo = (cambios = {}) => evento([], {
  clase: 'grupo', titulo: 'Colegio San Felipe', fin: SALIDA, cantidad: 42, montaje: null,
  items: [{descripcion: 'Habitación doble', cantidad: 21, categoria: 'hospedaje'}, {descripcion: 'Desayuno', cantidad: 42, categoria: 'alimentacion'}, {descripcion: 'Fogata', cantidad: 1, categoria: 'otro'}], ...cambios,
});

test('un grupo no necesita salón, mueve sus propias áreas y no pide montaje', async () => {
  const {gerencia, salones: [condor], db} = await montar();
  await assert.rejects(reservar(gerencia, evento([])), /Elige al menos un espacio/, 'un evento sí necesita salón');
  await assert.rejects(reservar(gerencia, evento([condor.id], {clase: 'inventada'})), /no existe/);
  const {id} = await reservar(gerencia, grupo());
  await reservar(gerencia, evento([condor.id]));
  await registrarPago(gerencia, id, 60_000, null);
  const claves = (await db.select().from(tareas).where(eq(tareas.operacionId, id))).map((t) => t.clave);
  assert.ok(['hospedaje.toallas', 'hospedaje.cuartos', 'cocina.camareros', 'bienvenida.lobby'].every((c) => claves.includes(c)));
  assert.ok(!claves.some((c) => c.startsWith('salon.') || c.startsWith('menaje.')));
  const [toallas] = await db.select().from(tareas).where(eq(tareas.clave, 'hospedaje.toallas'));
  assert.equal(toallas.cantidadRequerida, 84, 'dos por huésped');
  const {areas} = await publicarVersion(gerencia, id, grupo({cantidad: 50, clase: undefined}), null);
  assert.ok(areas.every((a) => !a.nuevas.length), 'al cambiarlo sigue siendo un grupo');
});

test('la cadena dice qué detonó cada tarea y delata lo acordado que nadie tiene a cargo', async () => {
  const {gerencia} = await montar();
  const {id} = await reservar(gerencia, grupo());
  await registrarPago(gerencia, id, 60_000, null);
  const [v] = (await mando(gerencia)).vuelos;
  const de = (categoria: string) => v.origenes.find((o) => o.categoria === categoria)!;
  assert.equal(de('hospedaje').tareaIds.length, 7);
  assert.equal(de('alimentacion').tareaIds.length, 3);
  assert.deepEqual([de('otro').items[0].descripcion, de('otro').tareaIds], ['Fogata', []]);
  assert.equal(new Set(v.origenes.flatMap((o) => o.tareaIds)).size, v.luces.length, 'toda tarea tiene un motivo');
});

test('la cadena también sirve para otra industria', () => {
  const items = [{descripcion: 'Holcim', cantidad: 100, categoria: 'cemento'}];
  const d = explotar({titulo: 'Entrega', cliente: 'C', inicio: INICIO, fin: FIN, cantidad: 100, recursos: ['Camión 1'], montaje: null, items, via: 'anticipo'}, ferreteria.reglas, HOY);
  const o = cadena(items, ferreteria.reglas, d.map((x) => ({id: x.clave, clave: x.clave})));
  assert.deepEqual(o.map((x) => [x.tipo, x.tareaIds]), [['item', ['stock.contar']], ['siempre', ['carga.foto']]]);
});

test('las etapas avanzan como un pedido: apartado, preparando, listo, en curso y cobrado', async () => {
  const {gerencia, db, salones: [condor]} = await montar();
  const {id} = await reservar(gerencia, evento([condor.id], {cantidad: 10, items: []}));
  const etapa = async (ahora: Date) => { const v = (await mando(en(gerencia, ahora))).vuelos.find((x) => x.id === id); return v && [v.etapa, v.completo]; };
  assert.deepEqual(await etapa(HOY), ['apartado', false]);
  await registrarPago(gerencia, id, 60_000, null);
  assert.deepEqual(await etapa(HOY), ['preparando', false]);
  const cerca = masHoras(INICIO, -2);
  for (const t of await db.select().from(tareas).where(eq(tareas.operacionId, id))) await cerrar(en(gerencia, cerca), t.id, {puntos: t.puntos, foto: {archivo: 'x.jpg', tipo: 'image/jpeg', bytes: 1}});
  assert.deepEqual(await etapa(cerca), ['listo', false]);
  assert.deepEqual(await etapa(masHoras(INICIO, 1)), ['en_curso', false]);
  assert.deepEqual(await etapa(masHoras(FIN, 1)), ['cobrado', false], 'terminó y falta cobrar: sigue a la vista');
  await registrarPago(en(gerencia, masHoras(FIN, 2)), id, 60_000, null);
  assert.equal(await etapa(masHoras(FIN, 3)), undefined, 'pagado y sin pendientes: ya no ocupa la pantalla');
  assert.deepEqual(etapaDe({estado: 'por_liquidar', inicio: INICIO, fin: FIN, totalCentavos: 1, pagadoCentavos: 1, luces: []}, masHoras(FIN, 1)), {etapa: 'cobrado', completo: true});
});

test('una regla no puede apuntar a una clase que no existe', async () => {
  await assert.rejects(montar({...hotelEventos, reglas: [{...hotelEventos.reglas[0], condicion: {tipo: 'siempre', clases: ['inventada']}}]}), /clase que no existe/);
});
