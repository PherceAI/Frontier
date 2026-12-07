import {test} from 'node:test';
import assert from 'node:assert/strict';
import {and, eq, inArray} from 'drizzle-orm';
import {avisos, empresas, operaciones, pushSuscripciones, tareas, turnos, usuarios} from '../lib/db/schema.ts';
import {desuscribir, leerAvisos, misAvisos, repartir, suscribir, type Carga} from '../nucleo/avisos.ts';
import {pedirExcepcion, registrarPago} from '../nucleo/confirmacion.ts';
import type {Ctx} from '../nucleo/ctx.ts';
import {marcarTurno} from '../nucleo/personal.ts';
import {cancelar, reservar} from '../nucleo/reservas.ts';
import {cerrar, destrabar} from '../nucleo/tareas.ts';
import {publicarVersion} from '../nucleo/versiones.ts';
import {recordar, revisar} from '../nucleo/vigilante.ts';
import {abrirPglite} from '../lib/db/index.ts';
import {en, evento, FIN, HOY, INICIO, masHoras, montar} from './ayuda.mts';

/** Cada prueba usa su propia base: el reparto mira la cola completa. El evento es el viernes a las 18:00. */
async function listo() {
  const m = await montar(undefined, await abrirPglite());
  const pepe = await m.persona('Pepe', 'empleado', 'bodega');
  const ana = await m.persona('Ana', 'empleado', 'bodega');
  const {id} = await reservar(m.gerencia, evento([m.salones[0].id]));
  await registrarPago(m.gerencia, id, 60_000, null);
  const a = (c: Ctx, h: number) => en(c, masHoras(INICIO, h));
  const t = async (clave: string) => (await m.db.select().from(tareas).where(and(eq(tareas.operacionId, id), eq(tareas.clave, clave))))[0];
  /** Lo nuevo desde la última vez que se miró. */
  let vistos: string[] = [];
  const nuevos = async () => {
    const todos = await m.db.select({id: avisos.id, nombre: usuarios.nombre, nivel: avisos.nivel, titulo: avisos.titulo}).from(avisos).innerJoin(usuarios, eq(usuarios.id, avisos.usuarioId));
    const r = todos.filter((x) => !vistos.includes(x.id)).map((x) => `${x.nivel} ${x.nombre}: ${x.titulo}`).sort();
    vistos = todos.map((x) => x.id);
    return r;
  };
  return {...m, pepe, ana, id, a, t, nuevos};
}

test('avisa a quien está en turno, una sola vez por hecho aunque dé mil vueltas', async () => {
  const {gerencia, pepe, a, nuevos} = await listo();
  await marcarTurno(a(pepe, -73), true);
  await revisar(a(gerencia, -73));
  assert.deepEqual(await nuevos(), [], 'todavía no toca');
  for (const h of [-72, -71.9, -71.5]) await revisar(a(gerencia, h));
  assert.deepEqual(await nuevos(), ['1 Pepe: 4 tareas para Bodega', '2 Gabriel: Hay áreas sin nadie en turno'], 'Ana no está en turno: no se le molesta');
  for (const h of [-56, -55.9]) await revisar(a(gerencia, h));
  assert.deepEqual((await nuevos()).filter((x) => x.startsWith('1')), ['1 Ana: Quedan 8 h', '1 Pepe: Quedan 8 h'], 'a Pepe se le olvidó cerrar su turno: ahora se avisa a toda el área');
});

test('si al área se le acaba de avisar un cambio, el recordatorio espera media hora', async () => {
  const {gerencia, pepe, salones, id, a, nuevos} = await listo();
  await marcarTurno(a(pepe, -60), true);
  await revisar(a(gerencia, -60));
  await nuevos();
  await publicarVersion(a(gerencia, -50), id, evento([salones[0].id], {cantidad: 160}), null);
  await revisar(a(gerencia, -50));
  assert.deepEqual((await nuevos()).filter((x) => x.includes('Pepe')), ['1 Pepe: Cambió «Congreso Andino»']);
  await revisar(a(gerencia, -49.4));
  assert.deepEqual((await nuevos()).filter((x) => x.includes('Pepe')), ['1 Pepe: Quedan 1 h 24 min']);
});

test('el conteo corto llega a Gerencia y, cerca del evento, también al Dueño', async () => {
  const {gerencia, pepe, a, t, nuevos} = await listo();
  const {id} = await t('menaje.vasos');
  for (const c of ['menaje.platos', 'menaje.cubiertos', 'menaje.sillas']) await cerrar(a(pepe, -71), (await t(c)).id, {cantidad: 150});
  await cerrar(a(pepe, -71), id, {cantidad: 120});
  await revisar(a(gerencia, -71));
  assert.ok((await nuevos()).includes('2 Gabriel: Bodega: faltan 30 vasos'));
  await revisar(a(gerencia, -23));
  assert.deepEqual((await nuevos()).filter((x) => x.includes('vasos')), ['3 Dora: Bodega: faltan 30 vasos', '3 Gabriel: Bodega: faltan 30 vasos']);
  await destrabar(a(gerencia, -23), id, 'Van 30 alquilados');
  assert.deepEqual(await nuevos(), ['1 Ana: Gabriel respondió', '1 Pepe: Gabriel respondió']);
});

test('una tarea vencida sube a Gerencia; si es crítica y falta poco, al Dueño', async () => {
  const {gerencia, a, nuevos} = await listo();
  await revisar(a(gerencia, -47));
  assert.ok((await nuevos()).includes('2 Gabriel: Bodega no ha confirmado 4 tareas'));
  await revisar(a(gerencia, -24));
  assert.ok((await nuevos()).includes('3 Dora: Bodega no ha confirmado 4 tareas'));
});

test('de noche espera a las 7:00, salvo quien está en turno y lo crítico', async () => {
  const {db, gerencia, pepe, ana, a, t} = await listo();
  const noche = -19 - 48; // miércoles 23:00
  await marcarTurno(a(ana, noche), true);
  for (const c of ['menaje.platos', 'menaje.cubiertos', 'menaje.sillas']) await cerrar(a(pepe, noche), (await t(c)).id, {cantidad: 150});
  await cerrar(a(pepe, noche), (await t('menaje.vasos')).id, {cantidad: 1});
  await revisar(a(gerencia, noche));
  await destrabar(a(gerencia, noche), (await t('menaje.vasos')).id, 'Ya van');
  const horas = async () => Object.fromEntries((await db.select({n: usuarios.nombre, d: avisos.enviarDesde}).from(avisos).innerJoin(usuarios, eq(usuarios.id, avisos.usuarioId)).where(inArray(avisos.titulo, ['Gabriel respondió', 'Bodega: faltan 149 vasos'])))
    .map((x) => [x.n, (x.d.getTime() - masHoras(INICIO, noche).getTime()) / 3_600_000]));
  assert.deepEqual(await horas(), {Ana: 0, Pepe: 8, Gabriel: 8});
});

test('reiniciar no pierde ni repite: reintenta, se rinde a la cuarta y olvida teléfonos muertos', async () => {
  const {db, gerencia, pepe, ana, a} = await listo();
  const ahora = masHoras(INICIO, -71);
  const fcm = 'https://fcm.googleapis.com/fcm/send/';
  await assert.rejects(suscribir(pepe, 'https://malo.example/x', {p256dh: 'a', auth: 'b'}), /navegador/);
  await suscribir(pepe, `${fcm}pepe`, {p256dh: 'a', auth: 'b'});
  await suscribir(ana, `${fcm}ana`, {p256dh: 'a', auth: 'b'});
  await revisar(a(gerencia, -71));

  const salio: [string, Carga][] = [];
  let caido = true;
  const enviar = async (s: {endpoint: string}, c: Carga) => {
    if (s.endpoint.endsWith('ana')) return 'muerta' as const;
    if (caido) throw new Error('sin internet');
    salio.push([s.endpoint, c]);
    return 'ok' as const;
  };
  assert.equal(await repartir(db, enviar, ahora), 0);
  assert.deepEqual((await db.select().from(pushSuscripciones)).map((s) => s.endpoint), [`${fcm}pepe`], 'el teléfono muerto se borra');
  caido = false;
  assert.equal(await repartir(db, enviar, masHoras(ahora, 0.5 / 60)), 0, 'antes de un minuto no insiste');
  await Promise.all([1, 2, 3].map(() => repartir(db, enviar, masHoras(ahora, 1 / 60))));
  await revisar(a(gerencia, -70.9));
  await repartir(db, enviar, masHoras(ahora, 1));
  assert.deepEqual(salio.map(([, c]) => [c.titulo, c.ruta]), [['4 tareas para Bodega', '/turno']], 'salió una vez');
  await desuscribir(pepe, `${fcm}pepe`);
  assert.equal((await db.select().from(pushSuscripciones)).length, 0);
});

test('lo que ya se resolvió o ya se leyó no suena en el teléfono, pero queda en la app', async () => {
  const {db, gerencia, pepe, a, t} = await listo();
  await suscribir(pepe, 'https://web.push.apple.com/pepe', {p256dh: 'a', auth: 'b'});
  await revisar(a(gerencia, -71));
  for (const c of ['menaje.vasos', 'menaje.platos', 'menaje.cubiertos', 'menaje.sillas']) await cerrar(a(pepe, -71), (await t(c)).id, {cantidad: 150});
  assert.equal(await repartir(db, async () => 'ok', masHoras(INICIO, -71)), 0);
  assert.deepEqual((await misAvisos(pepe)).map((x) => [x.titulo, x.leidoEn]), [['4 tareas para Bodega', null]]);
  await leerAvisos(a(pepe, -70));
  assert.ok((await misAvisos(pepe))[0].leidoEn);
});

test('el evento empieza y termina solo, y la vuelta deja su hora', async () => {
  const {db, empresaId, gerencia, pepe, id, a} = await listo();
  const estado = async () => (await db.select().from(operaciones).where(eq(operaciones.id, id)))[0].estado;
  await marcarTurno(a(pepe, -20), true);
  await revisar(a(gerencia, 1));
  assert.equal(await estado(), 'en_ejecucion');
  assert.ok((await db.select().from(turnos))[0].fin, 'cierra el turno olvidado');
  await revisar(en(gerencia, masHoras(FIN, 1)));
  assert.equal(await estado(), 'por_liquidar');
  assert.deepEqual((await db.select().from(empresas).where(eq(empresas.id, empresaId)))[0].revisadaEn, masHoras(FIN, 1));
});

test('un recordatorio por hora, la excepción avisa a quien decide y la cancelación al área', async () => {
  const {dueno, gerencia, salones, id, a, nuevos} = await listo();
  assert.deepEqual(await recordar(a(dueno, -70), id, 'area'), ['Ana', 'Pepe']);
  await assert.rejects(recordar(a(dueno, -70), id, 'area'), /hace poco/);
  await assert.rejects(recordar(a(dueno, -70), id, 'gerencia'), /nada pendiente/);
  await nuevos();
  const otro = await reservar(gerencia, evento([salones[1].id], {titulo: 'Sesión', cantidad: 50}));
  await pedirExcepcion(gerencia, otro.id, 'Paga después');
  assert.deepEqual(await nuevos(), ['2 Dora: Espera tu decisión']);
  await revisar(en(gerencia, masHoras(HOY, 43)));
  assert.deepEqual((await nuevos()).sort(), ['2 Dora: «Sesión» pierde su lugar en 5 h', '2 Gabriel: «Sesión» pierde su lugar en 5 h']);
  await cancelar(a(gerencia, -70), id, 'El cliente desistió');
  assert.deepEqual(await nuevos(), ['1 Ana: Se canceló «Congreso Andino»', '1 Pepe: Se canceló «Congreso Andino»']);
});
