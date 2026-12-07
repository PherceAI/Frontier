import {test} from 'node:test';
import assert from 'node:assert/strict';
import {abrirPglite} from '../lib/db/index.ts';
import {DEMO, sembrarDemo} from '../lib/db/demo.ts';
import {entrarConClave} from '../nucleo/personal.ts';
import {vigilar} from '../nucleo/vigia.ts';
import {HOY, masHoras, montar} from './ayuda.mts';

test('la Torre nota plazos, avisos sin respuesta y lugares por perderse', async () => {
  const db = await abrirPglite();
  await sembrarDemo(db, HOY);
  const [d, g] = await Promise.all([DEMO.dueno, DEMO.gerencia].map((c) => entrarConClave(db, c, DEMO.clave, HOY)));
  const notas = async (u: typeof d, horas: number) => (await vigilar({db, empresaId: u.empresaId, actor: u, ahora: masHoras(HOY, horas)})).map((n) => [n.nivel, n.texto]);

  const bien = ['verde', 'El equipo cerró 3 tareas en las últimas 24 horas.'];
  const turnos = ['amarillo', 'Recepción, Audio y mantenimiento y Montaje tienen tareas activas y nadie en turno.'];
  assert.deepEqual(await notas(d, 0), [turnos, bien], 'un aviso recién llegado todavía no se le cuenta al Dueño');
  assert.deepEqual(await notas(d, 1), [['naranja', 'Bodega espera respuesta de Gerencia desde hace 1 h: faltan 30 vasos, para «Congreso Andino de Turismo».'], turnos, bien]);
  assert.deepEqual(await notas(g, 1), [bien], 'Gerencia ya ve avisos y turnos en su pantalla');
  assert.deepEqual((await notas(g, 18))[1], ['naranja', '«Congreso Andino de Turismo» tiene 1 tarea fuera de hora. Conviene hablar con Cocina.']);
  const tarde = await notas(g, 46);
  assert.deepEqual(tarde.map((n) => n[0]), ['rojo', 'rojo', 'amarillo'], 'primero lo más grave');
  assert.equal(tarde[2][1], '«Sesión solemne» pierde su lugar en 2 h si no se confirma.');
});

test('una empresa sin movimiento no recibe notas ni ve las de otra', async () => {
  const db = await abrirPglite();
  await sembrarDemo(db, HOY);
  assert.deepEqual(await vigilar((await montar(undefined, db)).dueno), []);
});
