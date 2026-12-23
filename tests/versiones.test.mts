import {test} from 'node:test';
import assert from 'node:assert/strict';
import {and, eq} from 'drizzle-orm';
import {avisos, bloqueos, operaciones, reservas, tareas, usuarios} from '../lib/db/schema.ts';
import {verificarBitacora} from '../nucleo/bitacora.ts';
import {registrarPago} from '../nucleo/confirmacion.ts';
import type {Ctx} from '../nucleo/ctx.ts';
import {reservar} from '../nucleo/reservas.ts';
import {cerrar} from '../nucleo/tareas.ts';
import {prever, publicarVersion} from '../nucleo/versiones.ts';
import {en, evento, FIN, INICIO, masHoras, montar} from './ayuda.mts';

/** Un evento de 120 personas, a 60 horas de empezar, con Bodega y Cocina trabajando. */
async function enMarcha() {
  const m = await montar();
  const base = evento([m.salones[0].id], {cantidad: 120});
  const {id} = await reservar(m.gerencia, base);
  await registrarPago(m.gerencia, id, 60_000, null);
  const ahora = masHoras(INICIO, -60);
  const a60 = (c: Ctx) => en(c, ahora);
  const t = async (clave: string) => (await m.db.select().from(tareas).where(and(eq(tareas.operacionId, id), eq(tareas.clave, clave))))[0];
  const recibieron = async () => (await m.db.select({nombre: usuarios.nombre, texto: avisos.texto}).from(avisos).innerJoin(usuarios, eq(usuarios.id, avisos.usuarioId))
    .where(eq(avisos.operacionId, id))).map((a) => `${a.nombre}: ${a.texto}`);
  const gente = {pepe: a60(await m.persona('Pepe', 'empleado', 'bodega')), luis: a60(await m.persona('Luis', 'empleado', 'audio')), rosa: a60(await m.persona('Rosa', 'empleado', 'cocina'))};
  return {...m, ...gente, base, id, t, recibieron, g: a60(m.gerencia), ahora};
}

test('de 120 a 150 personas: Bodega y Cocina vuelven a revisar, Audio no se entera', async () => {
  const {base, id, t, recibieron, g, pepe, rosa} = await enMarcha();
  await cerrar(pepe, (await t('menaje.vasos')).id, {cantidad: 120});
  await cerrar(pepe, (await t('menaje.platos')).id, {cantidad: 200});
  await cerrar(pepe, (await t('menaje.sillas')).id, {cantidad: 110});
  await cerrar(rosa, (await t('cocina.insumos')).id, {puntos: (await t('cocina.insumos')).puntos});

  const vista = await prever(g, id, {...base, cantidad: 150});
  assert.deepEqual(vista.cambios, ['Personas: 120 → 150']);
  assert.deepEqual(vista.areas.filter((a) => a.revisan.length).map((a) => a.nombre), ['Cocina', 'Bodega']);
  assert.equal((await t('menaje.vasos')).estado, 'verificada', 'prever no cambia nada');

  const r = await publicarVersion(g, id, {...base, cantidad: 150}, 'El cliente sumó invitados');
  assert.equal(r.version, 2);
  const vasos = await t('menaje.vasos');
  assert.deepEqual([vasos.estado, vasos.cantidadRequerida, vasos.cantidadContada, vasos.cambio], ['reconfirmar', 150, 120, 'Personas: 120 → 150']);
  const platos = await t('menaje.platos');
  assert.deepEqual([platos.estado, platos.cantidadRequerida], ['verificada', 150], 'ya había contado 200: alcanza y no se le molesta');
  const sillas = await t('menaje.sillas');
  assert.equal(sillas.estado, 'bloqueada', 'sigue en manos de Gerencia');
  assert.equal((await t('cocina.insumos')).estado, 'reconfirmar');
  assert.equal((await t('salon.montaje')).estado, 'pendiente', 'aún no empieza: solo cambia el texto');
  assert.match((await t('salon.montaje')).detalle!, /150/);
  assert.equal((await t('audio.pilas')).versionOperacion, 1, 'Audio no se toca');
  assert.deepEqual((await recibieron()).sort(), [
    'Pepe: Personas: 120 → 150. Revisa otra vez: Contar vasos y Contar juegos de cubiertos.', 'Rosa: Personas: 120 → 150. Revisa otra vez: Asegurar insumos del menú.',
  ]);
  assert.deepEqual(await cerrar(pepe, vasos.id, {cantidad: 150}), {estado: 'verificada', faltante: 0});
  assert.equal((await t('menaje.vasos')).cambio, null);
  assert.equal((await verificarBitacora(g)).ok, true);
});

test('un conteo corto se recalcula solo cuando cambia la cantidad', async () => {
  const {db, base, id, t, g, pepe} = await enMarcha();
  const {id: sillas} = await t('menaje.sillas');
  await cerrar(pepe, sillas, {cantidad: 110});
  await publicarVersion(g, id, {...base, cantidad: 150}, null);
  const abierto = async () => (await db.select().from(bloqueos).where(eq(bloqueos.tareaId, sillas)))[0];
  assert.deepEqual([(await abierto()).motivo, (await abierto()).faltante], ['Faltan 40 sillas', 40]);
  await publicarVersion(g, id, {...base, cantidad: 100}, null);
  assert.ok((await abierto()).resueltoEn);
  assert.equal((await t('menaje.sillas')).estado, 'reconfirmar');
});

test('si el nuevo horario choca, no cambia nada', async () => {
  const {db, salones, base, id, t, g} = await enMarcha();
  await reservar(g, evento([salones[0].id], {titulo: 'Boda', inicio: masHoras(INICIO, 24), fin: masHoras(FIN, 24)}));
  await assert.rejects(publicarVersion(g, id, {...base, inicio: masHoras(INICIO, 23), fin: masHoras(FIN, 23)}, null), /ocupado.*Boda/);
  const [op] = await db.select().from(operaciones).where(eq(operaciones.id, id));
  assert.deepEqual([op.versionActual, op.inicio], [1, INICIO]);
  assert.equal((await t('menaje.vasos')).estado, 'pendiente');
  await assert.rejects(publicarVersion(g, id, base, null), /No hay cambios/);
});

test('moverlo una semana libera el salón y reprograma lo ya hecho', async () => {
  const {db, base, id, t, g, pepe, salones} = await enMarcha();
  await cerrar(pepe, (await t('menaje.vasos')).id, {cantidad: 120});
  await publicarVersion(g, id, {...base, inicio: masHoras(INICIO, 168), fin: masHoras(FIN, 168)}, null);
  const vasos = await t('menaje.vasos');
  assert.deepEqual([vasos.estado, vasos.activaEn, vasos.cantidadContada], ['pendiente', masHoras(INICIO, 168 - 72), null]);
  assert.equal((await db.select().from(reservas).where(eq(reservas.operacionId, id))).length, 1);
  await reservar(g, evento([salones[0].id], {titulo: 'Ocupa el hueco'}));
});

test('quitar el micrófono cancela lo de Audio; agregar un proyector crea lo suyo; y lo quitado puede volver', async () => {
  const {base, id, t, g} = await enMarcha();
  const proyector = {descripcion: 'Proyector', cantidad: 1, categoria: 'video'};
  await publicarVersion(g, id, {...base, items: [base.items[1], proyector]}, null);
  assert.deepEqual([(await t('audio.pilas')).estado, (await t('video.equipo')).estado], ['cancelada', 'pendiente']);
  await publicarVersion(g, id, base, null);
  assert.deepEqual([(await t('audio.pilas')).estado, (await t('video.equipo')).estado], ['pendiente', 'cancelada']);
});

test('bajar el valor puede confirmar la reserva, y nunca queda por debajo de lo pagado', async () => {
  const m = await montar();
  const base = evento([m.salones[0].id]);
  const {id} = await reservar(m.gerencia, base);
  await registrarPago(m.gerencia, id, 40_000, null);
  await assert.rejects(publicarVersion(m.gerencia, id, {...base, totalCentavos: 30_000}, null), /ya pagado/);
  await publicarVersion(m.gerencia, id, {...base, totalCentavos: 80_000}, null);
  assert.equal((await m.db.select().from(operaciones).where(eq(operaciones.id, id)))[0].estado, 'confirmada');
  const p = await m.persona('Pepe', 'empleado', 'bodega');
  await assert.rejects(publicarVersion(p, id, {...base, cantidad: 10}, null), /permiso/);
});
