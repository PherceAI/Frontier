import assert from 'node:assert/strict';
import {test} from 'node:test';
import {niveles} from '../componentes/mapa/edificio.ts';
import {PLANO_DEMO} from '../lib/db/demo.ts';
import {leerPlano, planoDeLaCasa} from '../lib/plano.ts';
import {encargar} from '../nucleo/encargos.ts';
import {casa, origenDeZona} from '../nucleo/mapa.ts';
import {parte} from '../nucleo/parte.ts';
import {marcarTurno} from '../nucleo/personal.ts';
import {asignar, cerrar, tomar} from '../nucleo/tareas.ts';
import {hotelEventos} from '../rubros/hotel-eventos.ts';
import {en, HOY, INICIO, listo, masHoras} from './ayuda.mts';

test('el plano se lee de una línea y dice qué parte no se entiende', () => {
  const [cuartos, salon] = leerPlano('Cuartos = cuartos @ 1-5: 0 11 0 13; Salón Cóndor = salon @ -1: -4.5 24 0 13;');
  assert.deepEqual([cuartos.piso, cuartos.hasta, cuartos.x], [1, 5, [0, 11]]);
  assert.deepEqual([salon.clave, salon.piso, salon.hasta, salon.x[0]], ['salon-condor', -1, -1, -4.5]);
  assert.deepEqual(leerPlano(undefined), []);
  assert.throws(() => leerPlano('Sala sin medidas'), /no se entiende: «Sala sin medidas»/);
  assert.throws(() => leerPlano('Sala = salon @ 0: 9 2 0 4'), /al revés/);
  assert.throws(() => leerPlano('Sala = salon @ 0: 0 2 0 4; SALA = salon @ 1: 0 2 0 4'), /repite/);
});

test('un plano mal escrito deja sin mapa, no sin Torre', (t) => {
  const dicho = t.mock.method(console, 'error', () => {});
  assert.deepEqual(planoDeLaCasa('Sala'), []);
  assert.equal(dicho.mock.callCount(), 1);
});

test('con la casa abierta ningún piso tapa al de abajo, y cerrada cada uno está en su altura', () => {
  const pisos = niveles(leerPlano(PLANO_DEMO)).sort((a, b) => a.hasta - b.hasta);
  assert.deepEqual(pisos.map((n) => n.hasta), [-1, 0, 5, 6]);
  assert.equal(pisos.find((n) => n.hasta === 5)!.bloque, 4);
  for (let i = 1; i < pisos.length; i++) {
    assert.ok(pisos[i].abierto > pisos[i - 1].abierto + 2, `el piso ${pisos[i].hasta} quedó pegado`);
    assert.ok(pisos[i].cerrado > pisos[i - 1].cerrado);
  }
});

test('la casa por dentro sigue a la gente: falta, viene en camino y queda puesto', async () => {
  const m = await listo();
  const [salon] = m.salones;
  const luis = await m.persona('Luis Mora', 'empleado', 'audio');
  const plano = leerPlano(`${salon.nombre} = salon @ 0: 0 14 0 8; Bodega = bodega @ 0: 14 20 0 8; Bodega alta = bodega @ 1: 14 20 0 8`);
  const ver = async (h: number) => { const c = m.a(m.gerencia, h); const {zonas, fuera} = await casa(c, await parte(c), plano, hotelEventos.mapa!); return {salon: zonas[0], bodega: zonas[1], alta: zonas[2], fuera}; };
  const microfono = (z: {cosas: {objeto: string | null; estado: string; dice: string}[]}) => { const c = z.cosas.find((x) => x.objeto === 'microfono')!; return [c.estado, c.dice]; };

  // Lejos del evento el salón está libre, y solo dice lo que sigue.
  const lejos = await casa(m.gerencia, await parte(m.gerencia), plano, hotelEventos.mapa!);
  assert.equal(lejos.zonas[0].evento, null);
  assert.match(lejos.zonas[0].proximo!, /^Congreso Andino/);

  const pilas = await m.t('audio.pilas');
  const h = (pilas.activaEn.getTime() - INICIO.getTime()) / 3_600_000 + 0.1;
  await marcarTurno(m.a(luis, h), true);
  assert.deepEqual(microfono((await ver(h)).salon), ['falta', 'Nadie lo ha tomado']);
  assert.equal((await ver(h)).salon.evento!.cantidad, 150);
  const apurado = (await ver(-1)).salon;
  assert.equal(apurado.dice, `${apurado.cosas.filter((c) => c.estado === 'falta').length} por resolver`);
  assert.deepEqual((await ver(h)).fuera.map((x) => x.nombre), ['Luis Mora']);

  await asignar(m.a(m.gerencia, h), pilas.id, luis.actor.id!);
  assert.deepEqual(microfono((await ver(h)).salon), ['camino', 'Se le pidió a Luis']);

  await tomar(m.a(luis, h), pilas.id);
  const tomada = await ver(h);
  assert.deepEqual(microfono(tomada.salon), ['camino', 'Con Luis']);
  assert.deepEqual(tomada.salon.gente.map((x) => [x.nombre, x.tareaId]), [['Luis Mora', pilas.id]]);
  assert.deepEqual(tomada.fuera, []);

  await cerrar(m.a(luis, h), pilas.id, {puntos: pilas.puntos});
  const hecha = await ver(h);
  assert.deepEqual(microfono(hecha.salon), ['listo', 'Lo dejó Luis']);
  assert.equal(hecha.salon.evento!.hechas, tomada.salon.evento!.hechas + 1);
});

test('una bodega de dos pisos no cuenta dos veces lo mismo, y lo pedido en una zona se queda en ella', async () => {
  const m = await listo();
  const plano = leerPlano('Bodega = bodega @ 0: 0 6 0 8; Bodega alta = bodega @ 1: 0 6 0 8; Terraza = terraza @ 2: 0 6 0 8');
  const ver = async () => { const c = en(m.gerencia, masHoras(HOY, 1)); return (await casa(c, await parte(c), plano, hotelEventos.mapa!)).zonas; };
  await marcarTurno(m.pepe, true);
  const [antes] = await ver();
  assert.deepEqual(antes.gente.map((x) => x.nombre), ['Pepe']);

  await encargar(m.gerencia, {titulo: 'Subir 4 sillas', areaId: antes.areaId!, venceEn: masHoras(HOY, 5), origen: origenDeZona('terraza', 'uno')});
  const [baja, alta, terraza] = await ver();
  assert.ok(terraza.cosas.some((c) => c.titulo === 'Subir 4 sillas'));
  assert.ok(baja.cosas.some((c) => c.titulo === 'Subir 4 sillas'));
  assert.deepEqual([alta.cosas.length, alta.gente.length], [0, 0]);
});

test('el dinero no llega al mapa', async () => {
  const m = await listo();
  const c = m.a(m.gerencia, -20);
  const p = await parte(c);
  const viva = {...p.fuentes[0], estado: 'viva' as const, areaClave: 'bodega', pulso: {cifras: [{nombre: 'Compras del mes', valor: '$ 900', dinero: true}, {nombre: 'Bajo el mínimo', valor: '4'}]}};
  const {zonas} = await casa(c, {...p, fuentes: [viva]} as unknown as Parameters<typeof casa>[1], leerPlano('Bodega = bodega @ 0: 0 6 0 8'), hotelEventos.mapa!);
  assert.deepEqual(zonas[0].cifras, [{nombre: 'Bajo el mínimo', valor: '4'}]);
});
