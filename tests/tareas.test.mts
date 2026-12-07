import {test} from 'node:test';
import assert from 'node:assert/strict';
import {and, eq} from 'drizzle-orm';
import {bloqueos, tareas, type EstadoTarea} from '../lib/db/schema.ts';
import type {Ctx} from '../nucleo/ctx.ts';
import {registrarPago} from '../nucleo/confirmacion.ts';
import {reservar} from '../nucleo/reservas.ts';
import {nivelOperacion, nivelTarea} from '../nucleo/semaforo.ts';
import {cerrar, destrabar, reportar, tomar} from '../nucleo/tareas.ts';
import {ferreteria} from '../rubros/ferreteria.ts';
import {en, evento, INICIO, masHoras, montar} from './ayuda.mts';

async function confirmado() {
  const m = await montar();
  const {id} = await reservar(m.gerencia, evento([m.salones[0].id]));
  await registrarPago(m.gerencia, id, 60_000, null);
  const tarea = async (clave: string) =>
    (await m.db.select().from(tareas).where(and(eq(tareas.operacionId, id), eq(tareas.clave, clave))))[0];
  const a72 = (c: Ctx) => en(c, masHoras(INICIO, -71));
  return {...m, id, tarea, a72, pepe: a72(await m.persona('Pepe', 'empleado', 'bodega')), juan: a72(await m.persona('Juan', 'empleado', 'bodega'))};
}

test('contar 120 de 150 no cierra: bloquea, dice cuánto falta y al recontar se resuelve', async () => {
  const {db, tarea, pepe, juan, gerencia, a72} = await confirmado();
  const {id} = await tarea('menaje.vasos');
  await assert.rejects(cerrar(pepe, id, {}), /Escribe cuántos/);
  assert.deepEqual(await cerrar(pepe, id, {cantidad: 120}), {estado: 'bloqueada', faltante: 30});
  const [b] = await db.select().from(bloqueos).where(eq(bloqueos.tareaId, id));
  assert.deepEqual([b.faltante, b.motivo, b.resueltoEn], [30, 'Faltan 30 vasos', null]);

  await assert.rejects(destrabar(pepe, id, 'ya'), /permiso/);
  await destrabar(a72(gerencia), id, 'Llegan 30 alquilados mañana');
  const t = await tarea('menaje.vasos');
  assert.deepEqual([t.estado, t.nota], ['pendiente', 'Llegan 30 alquilados mañana']);

  assert.deepEqual(await cerrar(juan, id, {cantidad: 155}), {estado: 'verificada', faltante: 0});
  const fin = await tarea('menaje.vasos');
  assert.deepEqual([fin.cerradaPor, fin.cantidadContada], [juan.actor.id, 155]);
});

test('recontar completo cierra aunque Gerencia no haya respondido', async () => {
  const {db, tarea, pepe} = await confirmado();
  const {id} = await tarea('menaje.platos');
  await cerrar(pepe, id, {cantidad: 100});
  await cerrar(pepe, id, {cantidad: 130});
  const abiertos = await db.select().from(bloqueos).where(eq(bloqueos.tareaId, id));
  assert.deepEqual(abiertos.map((b) => b.faltante), [20], 'el bloqueo abierto se actualiza, no se duplica');
  await cerrar(pepe, id, {cantidad: 150});
  assert.ok((await db.select().from(bloqueos).where(eq(bloqueos.tareaId, id)))[0].resueltoEn);
});

test('si otro ya la cerró, se dice quién y no se pisa', async () => {
  const {tarea, pepe, juan} = await confirmado();
  const {id} = await tarea('menaje.vasos');
  await tomar(pepe, id);
  assert.equal((await tarea('menaje.vasos')).estado, 'en_proceso');
  await cerrar(pepe, id, {cantidad: 150});
  await assert.rejects(cerrar(juan, id, {cantidad: 10}), /Ya la cerró Pepe/);
});

test('solo responde el área dueña, a tiempo y con la evidencia pedida', async () => {
  const {tarea, pepe, persona} = await confirmado();
  const montaje = await tarea('salon.montaje');
  await assert.rejects(cerrar(pepe, montaje.id, {}), /otra área/);
  const mario = await persona('Mario', 'empleado', 'montaje');
  await assert.rejects(cerrar(mario, montaje.id, {}), /Todavía no/);
  const aTiempo = en(mario, masHoras(INICIO, -2));
  await assert.rejects(cerrar(aTiempo, montaje.id, {}), /foto/);
  await cerrar(aTiempo, montaje.id, {foto: {archivo: 'a.jpg', tipo: 'image/jpeg', bytes: 10}});
  assert.equal((await tarea('salon.montaje')).estado, 'verificada');
});

test('pedir ayuda bloquea la tarea; otra empresa no la ve', async () => {
  const {tarea, pepe} = await confirmado();
  const {id} = await tarea('menaje.sillas');
  await reportar(pepe, id, 'Está dañado');
  assert.equal((await tarea('menaje.sillas')).estado, 'bloqueada');
  const ajena = await montar();
  await assert.rejects(cerrar(ajena.gerencia, id, {cantidad: 150}), /no existe/);
});

test('semáforo: verde, amarillo, naranja y rojo según tiempo y bloqueo', () => {
  const t = (estado: EstadoTarea, critica = true) => ({estado, critica, activaEn: masHoras(INICIO, -72), venceEn: masHoras(INICIO, -48)});
  const nivel = (tarea: ReturnType<typeof t>, h: number) => nivelTarea(tarea, INICIO, masHoras(INICIO, h), 24);
  assert.equal(nivel(t('pendiente'), -80), 'verde');
  assert.equal(nivel(t('pendiente'), -60), 'amarillo');
  assert.equal(nivel(t('bloqueada'), -60), 'naranja');
  assert.equal(nivel(t('pendiente'), -40), 'naranja');
  assert.equal(nivel(t('bloqueada', false), -20), 'rojo');
  assert.equal(nivel(t('pendiente'), -20), 'rojo');
  assert.equal(nivel(t('pendiente', false), -20), 'naranja');
  assert.equal(nivel(t('verificada'), -1), 'verde');
  assert.equal(nivelOperacion(['verde', 'naranja', 'amarillo']), 'naranja');
  assert.equal(nivelOperacion([]), 'verde');
});

test('núcleo agnóstico: una entrega de ferretería funciona solo con configuración', async () => {
  const f = await montar(ferreteria);
  const {id} = await reservar(f.gerencia, evento([f.salones[0].id], {
    titulo: 'Obra Norte', cantidad: 80, montaje: null, items: [{descripcion: 'Cemento', cantidad: 80, categoria: 'cemento'}],
  }));
  await registrarPago(f.gerencia, id, 36_000, null);
  const suyas = await f.db.select().from(tareas).where(eq(tareas.operacionId, id));
  assert.deepEqual(suyas.map((t) => t.titulo).sort(), ['Contar quintales de cemento', 'Foto de la carga en Camión 1']);
  const patio = en(await f.persona('Rosa', 'empleado', 'patio'), masHoras(INICIO, -20));
  assert.equal((await cerrar(patio, suyas.find((t) => t.evidencia === 'numero')!.id, {cantidad: 60})).faltante, 20);
});
