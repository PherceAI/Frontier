import {test} from 'node:test';
import assert from 'node:assert/strict';
import {and, eq} from 'drizzle-orm';
import {bitacora} from '../lib/db/schema.ts';
import {hecho, loQueCambia} from '../lib/textos.ts';
import {conversar} from '../nucleo/conversar.ts';
import {guardarPulsos, Pulsos} from '../nucleo/fuentes.ts';
import {mandar, type Pedido} from '../nucleo/mandar.ts';
import {parte} from '../nucleo/parte.ts';
import {hotelEventos} from '../rubros/hotel-eventos.ts';
import {ErrorNucleo} from '../nucleo/ctx.ts';
import {en, HOY, masHoras, montar} from './ayuda.mts';

const ORIGEN = 'lavanderia:2026-12-07|bajada|rosa';
async function conPendiente() {
  const m = await montar();
  const rosa = await m.persona('Rosa Guamán', 'empleado', 'habitaciones');
  const torre = {...m.gerencia, actor: {id: null, nombre: 'Torre', perfil: 'gerencia' as const}};
  await guardarPulsos(torre, Pulsos.parse({aplicaciones: [{id: 'lavanderia', nombre: 'Lavandería', color: '#000', url: 'https://central.prueba/a/lavanderia', estado: 'ok', pulso: {
    frase: 'Va', nivel: 'atencion', pendientes: [
      {clave: '2026-12-07|bajada|rosa', texto: 'Rosa Guamán todavía no registra la ropa que bajó', nivel: 'atencion', avisado: masHoras(HOY, -0.5).toISOString(), acciones: [
        {clave: 'recordar', texto: 'Recordárselo otra vez', datos: {que: 'bajada', persona: 'rosa@prueba.ec'}}, {clave: 'descansa', texto: 'Hoy descansa', explica: 'No se le reclama nada hoy.', datos: {persona: 'rosa@prueba.ec'}}]},
      {clave: 'reporte', texto: 'Falta subir el reporte de habitaciones de hoy', nivel: 'urgente', acciones: [{clave: 'recordar', texto: 'Pedírselo a Recepción', datos: {que: 'reporte'}}]},
      {clave: 'viejo', texto: 'Algo que nadie sabe hacer', nivel: 'atencion'},
    ],
  }}]}), () => 'lavanderia');
  const pedidos: Pedido[] = [];
  const pedir = async (p: Pedido) => { pedidos.push(p); return {hecho: true, dice: 'Listo. Le llegó el aviso a Rosa Guamán.'}; };
  return {...m, rosa, pedidos, pedir};
}

test('lo pendiente en otra aplicación trae sus botones, sin los datos de adentro', async () => {
  const {gerencia} = await conPendiente();
  const {asuntos} = await parte(gerencia);
  const a = asuntos.find((x) => x.origen === ORIGEN)!;
  assert.deepEqual(a.acciones, [{clave: 'recordar', texto: 'Recordárselo otra vez', explica: null}, {clave: 'descansa', texto: 'Hoy descansa', explica: 'No se le reclama nada hoy.'}]);
  assert.match(a.porque, /^Lo cuenta Lavandería\. Se le recordó hace 30 min\.$/);
  assert.equal(a.app!.url, 'https://central.prueba/a/lavanderia');
  assert.doesNotMatch(JSON.stringify(asuntos), /rosa@prueba/);
  assert.deepEqual(asuntos.find((x) => x.origen === 'lavanderia:viejo')!.acciones, [], 'una aplicación que no ofrece nada sigue funcionando');
});

test('manda con los datos que dio la aplicación y deja escrito quién lo pidió', async () => {
  const {gerencia, db, empresaId, pedidos, pedir} = await conPendiente();
  assert.equal((await mandar(gerencia, {origen: ORIGEN, accion: 'recordar'}, pedir)).dice, 'Listo. Le llegó el aviso a Rosa Guamán.');
  assert.deepEqual(pedidos, [{app: 'lavanderia', accion: 'recordar', datos: {que: 'bajada', persona: 'rosa@prueba.ec'}, por: 'Gabriel'}]);
  const [b] = await db.select().from(bitacora).where(and(eq(bitacora.empresaId, empresaId), eq(bitacora.accion, 'app_mandada')));
  assert.equal(b.actorNombre, 'Gabriel');
  assert.equal(hecho(b.accion, b.detalle as Record<string, unknown>), 'usó «Recordárselo otra vez» en Lavandería: Le llegó el aviso a Rosa Guamán.');
  assert.doesNotMatch(JSON.stringify(b.detalle), /rosa@prueba/);
});

test('no manda lo que ya no está, lo que nadie ofreció, ni a quien no le toca mandar', async () => {
  const {gerencia, rosa, db, empresaId, pedidos, pedir} = await conPendiente();
  await assert.rejects(mandar(gerencia, {origen: 'lavanderia:otro', accion: 'recordar'}, pedir), /ya no está pendiente/);
  await assert.rejects(mandar(gerencia, {origen: ORIGEN, accion: 'borrar'}, pedir), /ya no está pendiente/);
  await assert.rejects(mandar(gerencia, {origen: 'inventada:x', accion: 'recordar'}, pedir), /ya no está pendiente/);
  await assert.rejects(mandar(rosa, {origen: ORIGEN, accion: 'recordar'}, pedir), /permiso/);
  await assert.rejects(mandar(en(gerencia, masHoras(HOY, 1)), {origen: ORIGEN, accion: 'recordar'}, pedir), /no logro hablar con Lavandería/, 'lo que dijo hace una hora ya no vale');
  await assert.rejects(mandar(gerencia, {origen: ORIGEN, accion: 'recordar'}, async () => { throw new ErrorNucleo('Rosa ya lo anotó.'); }), /ya lo anotó/);
  assert.equal(pedidos.length, 0);
  assert.equal((await db.select().from(bitacora).where(and(eq(bitacora.empresaId, empresaId), eq(bitacora.accion, 'app_mandada')))).length, 0, 'lo que no se hizo no queda como hecho');
});

test('al pedirle un recordatorio, ofrece hacerlo desde la aplicación que ya lo sabe', async () => {
  const {gerencia} = await conPendiente();
  const di = (t: string) => conversar(gerencia, t, {alias: hotelEventos.oido});
  const r = await di('Recuérdale a Rosa que anote la ropa');
  assert.deepEqual([r.hacer?.origen, r.hacer?.acciones.length], [ORIGEN, 2]);
  assert.match(r.dice, /Rosa Guamán todavía no registra la ropa que bajó\. Lo sé por Lavandería/);
  assert.ok(r.borrador, 'también puede preferir una orden');
  assert.equal((await di('Pídele a Recepción el reporte')).hacer?.origen, 'lavanderia:reporte');
  // Lo que ninguna aplicación tiene pendiente sigue siendo una orden de siempre.
  for (const t of ['Encárgale a Rosa que limpie la 204', 'Pídele a limpieza que barra la entrada', 'Recuérdale a mantenimiento cambiar el foco']) {
    const x = await di(t);
    assert.ok(!x.hacer && x.borrador, t);
  }
});

test('lo que cambia allá se dice con las palabras de esa aplicación, sin bajarle la mayúscula a un nombre', () => {
  const poner = {texto: 'Poner a Rosa', explica: 'Rosa está libre hoy.'};
  assert.deepEqual(loQueCambia([poner]), ['Rosa está libre hoy.']);
  assert.deepEqual(loQueCambia([poner, {texto: 'Recordárselo', explica: null}]), ['«Poner a Rosa»: Rosa está libre hoy.']);
  assert.deepEqual(loQueCambia([{texto: 'Recordárselo', explica: null}]), []);
});
