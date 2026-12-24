import {test} from 'node:test';
import assert from 'node:assert/strict';
import {eq} from 'drizzle-orm';
import {abrirPglite} from '../lib/db/index.ts';
import {DEMO, sembrarDemo} from '../lib/db/demo.ts';
import {usuarios} from '../lib/db/schema.ts';
import type {Ctx} from '../nucleo/ctx.ts';
import {areasSinTurno, equipo, excepcionesPendientes, expediente, franjas, miTurno, necesitanAyuda, porCobrar} from '../nucleo/consultas.ts';
import {entrarConClave, entrarConPin} from '../nucleo/personal.ts';
import {en, evento, FIN, HOY, masHoras, montar} from './ayuda.mts';
import {pedirExcepcion, resolverExcepcion} from '../nucleo/confirmacion.ts';
import {reservar} from '../nucleo/reservas.ts';

test('el hotel demo llena las tres vistas con datos coherentes', async () => {
  const db = await abrirPglite();
  await sembrarDemo(db, HOY);
  await sembrarDemo(db, HOY);
  const d = await entrarConClave(db, DEMO.dueno, DEMO.clave, HOY);
  const p = await entrarConPin(db, {codigo: DEMO.empresa, usuario: 'pepe', pin: DEMO.pin}, HOY);
  const ctx = (u: typeof usuarios.$inferSelect): Ctx => ({db, empresaId: u.empresaId, actor: u, ahora: HOY});

  const f = await franjas(ctx(d));
  assert.deepEqual(f.map((x) => [x.titulo, x.nivel]), [
    ['Caminantes del Altar', 'verde'], ['Reunión de directorio', 'amarillo'], ['Taller de seguridad industrial', 'amarillo'], ['Colegio San Felipe', 'naranja'],
    ['Congreso Andino de Turismo', 'naranja'], ['Sesión solemne', 'verde'], ['Boda Paredes León', 'verde'],
  ]);
  const congreso = f[4];
  assert.equal(congreso.motivo, 'Bodega: faltan 30 vasos');
  assert.deepEqual(congreso.areas.find((a) => a.nombre === 'Bodega'), {clave: 'bodega', nombre: 'Bodega', hechas: 1, total: 4, nivel: 'naranja'});
  const ayuda = await necesitanAyuda(ctx(d));
  assert.deepEqual(ayuda.map((a) => [a.motivo, a.por, a.contada, a.requerida]), [['Falta el riel, hay que comprarlo', 'Hugo Tapia', null, null], ['Faltan 24 toallas', 'Marta Guamán', 60, 84], ['Faltan 30 vasos', 'Pepe Ruiz', 120, 150]], 'las órdenes sueltas piden ayuda igual que los eventos');
  assert.deepEqual((await areasSinTurno(ctx(d))).map((a) => a.nombre), ['Limpieza', 'Salones', 'Audio y video']);
  assert.deepEqual((await excepcionesPendientes(ctx(d))).map((e) => e.cliente), ['Municipio']);
  assert.equal((await porCobrar(ctx(d))).reduce((s, x) => s + x.saldoCentavos, 0), 120_000 + 310_000 + 201_600 + 16_800);
  assert.equal((await equipo(ctx(d))).filter((e) => e.enTurno).length, 6);

  const t = await miTurno(ctx(p));
  assert.equal(t.enTurno, true);
  assert.deepEqual(t.activas.map((x) => [x.t.titulo, x.t.estado]), [['Contar juegos de cubiertos', 'en_proceso'], ['Contar sillas', 'pendiente'], ['Contar vasos', 'bloqueada']], 'solo ve Bodega; primero lo suyo');
  assert.ok(t.proximas.every((x) => x.area === 'Bodega'));

  const e = await expediente(ctx(d), congreso.id);
  assert.equal(e.pagadoCentavos, 120_000);
  assert.ok(e.historial.length >= 7);
  const otra = await montar();
  await assert.rejects(expediente({...otra.gerencia, db}, congreso.id), /no existe/);
});

test('un evento pasado sigue visible mientras tenga algo abierto, y lo no confirmado desaparece al vencer', async () => {
  const m = await montar();
  const {id} = await reservar(m.gerencia, evento([m.salones[0].id]));
  await reservar(m.gerencia, evento([m.salones[1].id], {titulo: 'Sin confirmar', cantidad: 50}));
  const ex = await pedirExcepcion(m.gerencia, id, 'Paga después');
  assert.equal((await franjas(m.dueno)).length, 2);
  await resolverExcepcion(m.dueno, ex.id, true, null);
  const despues = en(m.dueno, masHoras(FIN, 100));
  const [unica, ...resto] = await franjas(despues);
  assert.deepEqual([unica.titulo, unica.nivel, resto.length], ['Congreso Andino', 'rojo', 0]);
  assert.deepEqual((await porCobrar(despues)).map((x) => x.saldoCentavos), [120_000]);
});
