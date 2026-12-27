import {test} from 'node:test';
import assert from 'node:assert/strict';
import {and, eq} from 'drizzle-orm';
import {areas, tareas} from '../lib/db/schema.ts';
import {registrarPago} from '../nucleo/confirmacion.ts';
import type {Ctx} from '../nucleo/ctx.ts';
import {encargar} from '../nucleo/encargos.ts';
import {marca, parte} from '../nucleo/parte.ts';
import {marcarTurno} from '../nucleo/personal.ts';
import {reservar} from '../nucleo/reservas.ts';
import {cerrar} from '../nucleo/tareas.ts';
import {en, evento, HOY, masHoras, montar} from './ayuda.mts';

test('el parte junta lo que espera una decisión, primero lo más grave, y propone a quién', async () => {
  const {db, dueno: d, gerencia: g, persona, salones: [condor, quinde]} = await montar();
  const antes = en(g, masHoras(HOY, -120));
  const congreso = await reservar(antes, evento([condor.id], {titulo: 'Congreso Andino de Turismo', inicio: masHoras(HOY, 56), fin: masHoras(HOY, 60)}));
  await registrarPago(antes, congreso.id, 60_000, null);
  await reservar(g, evento([quinde.id], {titulo: 'Sesión solemne', cantidad: 60, inicio: masHoras(HOY, 144), fin: masHoras(HOY, 146)}));
  const pepe = await persona('Pepe Ruiz', 'empleado', 'bodega');
  await marcarTurno(pepe, true);
  await marcarTurno(await persona('Rosa Paguay', 'empleado', 'cocina'), true);
  for (const t of await db.select().from(tareas).where(eq(tareas.operacionId, congreso.id))) if (t.clave.startsWith('menaje.')) await cerrar(pepe, t.id, {cantidad: t.clave === 'menaje.vasos' ? 120 : 150});
  const ver = async (u: Ctx, horas: number) => (await parte(en(u, masHoras(HOY, horas))));

  const ahora = await ver(g, 0);
  assert.equal(ahora.asuntos[0].tipo, 'ayuda');
  assert.equal(ahora.asuntos[0].titulo, 'Bodega: faltan 30 vasos');
  assert.equal(ahora.asuntos[0].faltante, 30);
  assert.equal(ahora.cuenta.hechas, 3);
  assert.equal(ahora.cuenta.enTurno, 2);
  assert.notEqual(ahora.animo, 'calma', 'su cara dice lo mismo que los datos');
  assert.equal(ahora.dice[0], 'Bodega: faltan 30 vasos.', 'empieza por lo más urgente');
  assert.deepEqual((await ver(d, 0)).asuntos.map((a) => a.clave), ahora.asuntos.map((a) => a.clave), 'Dirección ve lo mismo que Gerencia');

  const tarde = await ver(g, 46);
  const vencida = tarde.asuntos.find((a) => a.tipo === 'vencida' && a.area === 'Cocina')!;
  assert.equal(vencida.propuesta?.nombre, 'Rosa Paguay', 'propone a quien cubre el área y está en turno');
  assert.ok(tarde.asuntos.some((a) => a.titulo === '«Sesión solemne» pierde su lugar en 2 h'));
  const orden = {rojo: 0, naranja: 1, amarillo: 2, verde: 3};
  assert.deepEqual(tarde.asuntos.map((a) => orden[a.nivel]), tarde.asuntos.map((a) => orden[a.nivel]).sort(), 'primero lo más grave');
});

test('una empresa sin movimiento está en calma y no ve lo de otra; la marca solo cambia si pasa algo', async () => {
  const {db, gerencia: g, empresaId} = await montar();
  const otra = await montar();
  const mantenimiento = async (empresa: string) => (await db.select().from(areas).where(and(eq(areas.empresaId, empresa), eq(areas.clave, 'mantenimiento'))))[0].id;
  const orden = async (empresa: string) => encargar(g, {titulo: 'Revisar el portón', areaId: await mantenimiento(empresa), venceEn: masHoras(HOY, 3)});
  const p = await parte(g);
  assert.deepEqual([p.asuntos, p.animo, p.cuenta.abiertas], [[], 'calma', 0]);
  assert.match(p.dice[0], /Todo en calma/);
  const antes = await marca(g);
  assert.equal(await marca(g), antes);
  await assert.rejects(orden(otra.empresaId), /Elige un área/, 'no se le puede encargar nada al área de otra empresa');
  assert.equal(await marca(g), antes);
  await orden(empresaId);
  assert.notEqual(await marca(g), antes);
  assert.equal((await parte(g)).ordenes.length, 1);
  assert.equal((await parte(otra.gerencia)).ordenes.length, 0);
});
