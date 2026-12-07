import {test} from 'node:test';
import assert from 'node:assert/strict';
import {eq} from 'drizzle-orm';
import {areas, empresas, turnos, usuarios} from '../lib/db/schema.ts';
import {hashClave} from '../lib/auth/clave.ts';
import {firmarToken, leerToken} from '../lib/auth/sesion.ts';
import {cambiarActivo, crearEmpleado, crearEnlace, entrarConClave, entrarConPin, marcarTurno, nuevoPin, usarEnlace, usuarioDeSesion} from '../nucleo/personal.ts';
import {en, HOY, masHoras, montar} from './ayuda.mts';

async function conPepe() {
  const m = await montar();
  const [area] = await m.db.select().from(areas).where(eq(areas.empresaId, m.empresaId));
  const [{codigo}] = await m.db.select().from(empresas).where(eq(empresas.id, m.empresaId));
  const pepe = await crearEmpleado(m.gerencia, {nombre: ' Pepe Ruiz ', usuario: ' Pepe ', areaIds: [area.id]});
  return {...m, area, codigo, pepe, entrar: (pin: string, ahora = HOY, usuario = 'PEPE') => entrarConPin(m.db, {codigo: codigo.toUpperCase(), usuario, pin}, ahora)};
}

test('alta con PIN de 4 dígitos; entra sin importar mayúsculas o espacios', async () => {
  const {pepe, entrar, gerencia, area, db} = await conPepe();
  assert.match(pepe.pin, /^\d{4}$/);
  const u = await entrar(pepe.pin);
  assert.deepEqual([u.id, u.nombre], [pepe.id, 'Pepe Ruiz']);
  const [fila] = await db.select().from(usuarios).where(eq(usuarios.id, pepe.id));
  assert.ok(!fila.pinHash!.includes(pepe.pin));
  await assert.rejects(crearEmpleado(gerencia, {nombre: 'Otro', usuario: 'pepe', areaIds: [area.id]}), /ya lo usa/);
  await assert.rejects(crearEmpleado(gerencia, {nombre: 'Otro', usuario: 'otro', areaIds: []}), /área/);
  await assert.rejects(entrar('0000', HOY, 'nadie'), /incorrecto/);
});

test('5 PIN equivocados bloquean 15 minutos; un PIN nuevo desbloquea', async () => {
  const {pepe, entrar, gerencia} = await conPepe();
  const malo = pepe.pin === '9999' ? '9998' : '9999';
  for (let i = 0; i < 5; i++) await assert.rejects(entrar(malo), /incorrecto/);
  await assert.rejects(entrar(pepe.pin), /espera/i, 'ni con el PIN correcto');
  assert.equal((await entrar(pepe.pin, masHoras(HOY, 0.26))).id, pepe.id);
  for (let i = 0; i < 5; i++) await assert.rejects(entrar(malo, masHoras(HOY, 1)), /incorrecto/);
  const pin = await nuevoPin(gerencia, pepe.id);
  assert.equal((await entrar(pin, masHoras(HOY, 1))).id, pepe.id);
});

test('dar de baja corta la sesión abierta, el PIN, el enlace y el turno', async () => {
  const {db, pepe, entrar, gerencia} = await conPepe();
  const token = firmarToken(await entrar(pepe.pin), HOY);
  const sesion = () => usuarioDeSesion(db, leerToken(token), HOY);
  const u = (await sesion())!;
  await marcarTurno({...gerencia, actor: {id: u.id, nombre: u.nombre, perfil: u.perfil}}, true);
  const enlace = await crearEnlace(gerencia, pepe.id);
  await cambiarActivo(gerencia, pepe.id, false);
  assert.equal(await sesion(), null);
  await assert.rejects(entrar(pepe.pin), /incorrecto/);
  await assert.rejects(usarEnlace(db, enlace, HOY), /ya no sirve/);
  assert.ok((await db.select().from(turnos).where(eq(turnos.usuarioId, pepe.id)))[0].fin);
  await cambiarActivo(gerencia, pepe.id, true);
  assert.equal(await sesion(), null, 'volver a activarlo no revive la sesión vieja');
  assert.equal((await entrar(pepe.pin)).id, pepe.id);
});

test('el enlace mágico sirve una vez y vence en 24 horas', async () => {
  const {db, pepe, gerencia} = await conPepe();
  const uno = await crearEnlace(gerencia, pepe.id);
  assert.equal((await usarEnlace(db, uno, HOY)).id, pepe.id);
  await assert.rejects(usarEnlace(db, uno, HOY), /ya no sirve/);
  await assert.rejects(usarEnlace(db, await crearEnlace(gerencia, pepe.id), masHoras(HOY, 25)), /ya no sirve/);
});

test('la sesión firmada no se puede alterar y vence según el perfil', async () => {
  const {db, pepe, entrar} = await conPepe();
  const token = firmarToken(await entrar(pepe.pin), HOY);
  assert.equal(leerToken(`${token}x`), null);
  assert.equal(leerToken(undefined), null);
  assert.equal(await usuarioDeSesion(db, leerToken(token), masHoras(HOY, 24 * 31)), null);
  assert.equal((await usuarioDeSesion(db, leerToken(token), masHoras(HOY, 24 * 29)))!.id, pepe.id);
});

test('dueño y gerencia entran con correo y clave; un empleado no puede crear gente', async () => {
  const m = await montar();
  const correo = `g-${m.empresaId}@prueba.ec`;
  await m.db.update(usuarios).set({correo, claveHash: await hashClave('clave-larga')}).where(eq(usuarios.id, m.gerencia.actor.id!));
  assert.equal((await entrarConClave(m.db, correo.toUpperCase(), 'clave-larga', HOY)).perfil, 'gerencia');
  await assert.rejects(entrarConClave(m.db, correo, 'otra', HOY), /incorrecta/);
  const pepe = await m.persona('Pepe', 'empleado', 'bodega');
  await assert.rejects(crearEmpleado(pepe, {nombre: 'X', usuario: 'x', areaIds: []}), /permiso/);
  const ajena = await montar();
  await assert.rejects(nuevoPin(ajena.gerencia, pepe.actor.id!), /no existe/);
  await assert.rejects(nuevoPin(m.gerencia, m.dueno.actor.id!), /no existe/, 'Gerencia solo administra empleados');
});

test('marcar turno dos veces no abre dos turnos', async () => {
  const m = await montar();
  const pepe = await m.persona('Pepe', 'empleado', 'bodega');
  await marcarTurno(pepe, true);
  await marcarTurno(pepe, true);
  await marcarTurno(en(pepe, masHoras(HOY, 8)), false);
  const suyos = await m.db.select().from(turnos).where(eq(turnos.usuarioId, pepe.actor.id!));
  assert.deepEqual(suyos.map((t) => t.fin), [masHoras(HOY, 8)]);
});
