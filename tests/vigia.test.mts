import {test} from 'node:test';
import assert from 'node:assert/strict';
import {eq} from 'drizzle-orm';
import {tareas} from '../lib/db/schema.ts';
import {registrarPago} from '../nucleo/confirmacion.ts';
import type {Ctx} from '../nucleo/ctx.ts';
import {marcarTurno} from '../nucleo/personal.ts';
import {reservar} from '../nucleo/reservas.ts';
import {cerrar} from '../nucleo/tareas.ts';
import {vigilar} from '../nucleo/vigia.ts';
import {en, evento, HOY, masHoras, montar} from './ayuda.mts';

test('la Torre nota plazos, avisos sin respuesta y lugares por perderse', async () => {
  const {db, dueno: d, gerencia: g, persona, salones: [condor, quinde]} = await montar();
  const antes = en(g, masHoras(HOY, -120));
  const proyector = [{descripcion: 'Proyector', cantidad: 1, categoria: 'video'}];
  const congreso = await reservar(antes, evento([condor.id], {titulo: 'Congreso Andino de Turismo', inicio: masHoras(HOY, 56), fin: masHoras(HOY, 60)}));
  await registrarPago(antes, congreso.id, 60_000, null);
  const taller = await reservar(antes, evento([quinde.id], {titulo: 'Taller', inicio: masHoras(HOY, 23), fin: masHoras(HOY, 27), cantidad: 18, items: proyector}));
  await registrarPago(antes, taller.id, 60_000, null);
  await reservar(g, evento([quinde.id], {titulo: 'Sesión solemne', cantidad: 60, inicio: masHoras(HOY, 144), fin: masHoras(HOY, 146)}));
  const pepe = await persona('Pepe Ruiz', 'empleado', 'bodega');
  await marcarTurno(pepe, true);
  await marcarTurno(await persona('Rosa Paguay', 'empleado', 'cocina'), true);
  for (const t of await db.select().from(tareas).where(eq(tareas.operacionId, congreso.id))) if (t.clave.startsWith('menaje.')) await cerrar(pepe, t.id, {cantidad: t.clave === 'menaje.vasos' ? 120 : 150});
  const notas = async (u: Ctx, horas: number) => (await vigilar(en(u, masHoras(HOY, horas)))).map((n) => [n.nivel, n.texto]);

  const bien = ['verde', 'El equipo cerró 3 tareas en las últimas 24 horas.'];
  const turnos = ['amarillo', 'Recepción, Limpieza y Audio y video tienen tareas activas y nadie en turno.'];
  assert.deepEqual(await notas(d, 0), [turnos, bien], 'un aviso recién llegado todavía no se le cuenta al Dueño');
  assert.deepEqual(await notas(d, 1), [['naranja', 'Bodega espera respuesta de Gerencia desde hace 1 h: faltan 30 vasos, para «Congreso Andino de Turismo».'], turnos, bien]);
  assert.deepEqual(await notas(g, 1), [bien], 'Gerencia ya ve avisos y turnos en su pantalla');
  assert.deepEqual((await notas(g, 18))[1], ['naranja', '«Congreso Andino de Turismo» tiene 1 tarea fuera de hora. Conviene hablar con Cocina.']);
  const tarde = await notas(g, 46);
  assert.deepEqual(tarde.map((n) => n[0]), ['rojo', 'rojo', 'amarillo'], 'primero lo más grave');
  assert.equal(tarde[2][1], '«Sesión solemne» pierde su lugar en 2 h si no se confirma.');
});

test('una empresa sin movimiento no recibe notas ni ve las de otra', async () => {
  assert.deepEqual(await vigilar((await montar()).dueno), []);
});
