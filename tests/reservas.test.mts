import {test} from 'node:test';
import assert from 'node:assert/strict';
import {and, eq, sql} from 'drizzle-orm';
import {bitacora, operaciones, reservas, tareas} from '../lib/db/schema.ts';
import {verificarBitacora} from '../nucleo/bitacora.ts';
import {pedirExcepcion, registrarPago, resolverExcepcion} from '../nucleo/confirmacion.ts';
import {cancelar, ocupacion, reservar} from '../nucleo/reservas.ts';
import {en, evento, FIN, HOY, INICIO, masHoras, montar} from './ayuda.mts';

const causa = (re: RegExp) => (e: any) => re.test(`${e.message} ${e.cause?.message ?? ''}`);

test('el mismo salón no se reserva dos veces, ni durante el montaje o desmontaje', async () => {
  const {gerencia, salones: [condor, quinde]} = await montar();
  await reservar(gerencia, evento([condor.id]));
  await assert.rejects(reservar(gerencia, evento([condor.id], {titulo: 'Boda'})), /Salón Cóndor.*Congreso Andino/);
  // Empieza 2 h después: cae en desmontaje (1 h) + montaje del siguiente (2 h).
  await assert.rejects(reservar(gerencia, evento([condor.id], {inicio: masHoras(FIN, 2), fin: masHoras(FIN, 5)})), /Salón Cóndor/);
  await reservar(gerencia, evento([condor.id], {titulo: 'Justo después', inicio: masHoras(FIN, 3), fin: masHoras(FIN, 5)}));
  await reservar(gerencia, evento([quinde.id], {cantidad: 50}));
});

test('un evento en dos salones se reserva completo o no se reserva', async () => {
  const {db, empresaId, gerencia, salones: [condor, quinde]} = await montar();
  await reservar(gerencia, evento([quinde.id], {cantidad: 50}));
  await assert.rejects(reservar(gerencia, evento([condor.id, quinde.id], {titulo: 'Feria'})), /Salón Quinde/);
  assert.equal((await db.select().from(operaciones).where(eq(operaciones.empresaId, empresaId))).length, 1);
});

test('la base rechaza el choque aunque se salte la aplicación', async () => {
  const {db, empresaId, gerencia, salones: [condor]} = await montar();
  const {id} = await reservar(gerencia, evento([condor.id]));
  await assert.rejects(
    db.insert(reservas).values({empresaId, operacionId: id, recursoId: condor.id, desde: INICIO, hasta: FIN}),
    causa(/reservas_sin_cruce/),
  );
});

test('rechaza capacidad superada, fechas pasadas, horario al revés y salones ajenos', async () => {
  const {gerencia, salones: [condor, quinde]} = await montar();
  const ajena = await montar();
  await assert.rejects(reservar(gerencia, evento([quinde.id])), /hasta 80/);
  await reservar(gerencia, evento([condor.id, quinde.id], {cantidad: 250}));
  await assert.rejects(reservar(gerencia, evento([condor.id], {inicio: masHoras(HOY, -5), fin: masHoras(HOY, -1)})), /ya pasó/);
  await assert.rejects(reservar(gerencia, evento([condor.id], {inicio: FIN, fin: INICIO})), /terminar después/);
  await assert.rejects(reservar(gerencia, evento([ajena.salones[0].id])), /no existe/);
  await assert.rejects(reservar(gerencia, evento([])), /al menos/);
});

test('un empleado no puede reservar', async () => {
  const {persona, salones: [condor]} = await montar();
  await assert.rejects(reservar(await persona('Pepe', 'empleado', 'bodega'), evento([condor.id])), /permiso/);
});

test('la tentativa vencida libera el salón; pagada tarde, revive solo si sigue libre', async () => {
  const {gerencia, salones: [condor, quinde]} = await montar();
  const a = await reservar(gerencia, evento([condor.id]));
  const b = await reservar(gerencia, evento([quinde.id], {titulo: 'Taller', cantidad: 50}));
  const tarde = en(gerencia, masHoras(HOY, 49));
  assert.deepEqual(await ocupacion(tarde, INICIO, FIN), []);
  await reservar(tarde, evento([condor.id], {titulo: 'Boda'}));
  await assert.rejects(registrarPago(tarde, a.id, 60_000, null), /Boda/);
  assert.equal((await registrarPago(tarde, b.id, 60_000, null)).estado, 'confirmada');
});

test('se confirma al juntar el 50 %, y solo entonces nacen las tareas', async () => {
  const {db, gerencia, salones: [condor]} = await montar();
  const {id} = await reservar(gerencia, evento([condor.id]));
  const cuantas = async () => (await db.select().from(tareas).where(eq(tareas.operacionId, id))).length;
  assert.deepEqual(await registrarPago(gerencia, id, 40_000, 'Transf. 1'), {estado: 'tentativa', faltaCentavos: 20_000});
  assert.equal(await cuantas(), 0);
  assert.deepEqual(await registrarPago(gerencia, id, 20_000, null), {estado: 'confirmada', faltaCentavos: 0});
  assert.equal(await cuantas(), 12);
  await registrarPago(gerencia, id, 60_000, 'Saldo');
  assert.equal(await cuantas(), 12, 'pagar el saldo no duplica tareas');
  await assert.rejects(registrarPago(gerencia, id, 1, null), /supera/);
});

test('la excepción la aprueba el dueño, confirma el evento y crea el cobro', async () => {
  const {db, dueno, gerencia, salones: [condor]} = await montar();
  const {id} = await reservar(gerencia, evento([condor.id]));
  await assert.rejects(pedirExcepcion(gerencia, id, '  '), /motivo/);
  const ex = await pedirExcepcion(gerencia, id, 'Entidad pública: paga después');
  await assert.rejects(pedirExcepcion(gerencia, id, 'Otra vez'), /pendiente/);
  await assert.rejects(resolverExcepcion(gerencia, ex.id, true, null), /permiso/);
  await resolverExcepcion(dueno, ex.id, true, 'Con orden de compra');
  await assert.rejects(resolverExcepcion(dueno, ex.id, false, null), /ya fue resuelta/);
  const [op] = await db.select().from(operaciones).where(eq(operaciones.id, id));
  assert.deepEqual([op.estado, op.confirmadaVia], ['confirmada', 'excepcion']);
  const suyas = await db.select().from(tareas).where(eq(tareas.operacionId, id));
  assert.equal(suyas.filter((t) => t.clave.startsWith('pago-posterior.')).length, 2);
});

test('rechazar la excepción deja la reserva como estaba', async () => {
  const {db, dueno, gerencia, salones: [condor]} = await montar();
  const {id} = await reservar(gerencia, evento([condor.id]));
  const ex = await pedirExcepcion(gerencia, id, 'Cliente frecuente');
  await resolverExcepcion(dueno, ex.id, false, 'Pide el anticipo');
  const [op] = await db.select().from(operaciones).where(eq(operaciones.id, id));
  assert.equal(op.estado, 'tentativa');
});

test('cancelar libera el salón, cierra las tareas y descarta la excepción pendiente', async () => {
  const {db, dueno, gerencia, salones: [condor]} = await montar();
  const {id} = await reservar(gerencia, evento([condor.id]));
  const ex = await pedirExcepcion(gerencia, id, 'Paga después');
  await registrarPago(gerencia, id, 60_000, null);
  await assert.rejects(resolverExcepcion(dueno, ex.id, true, null), /ya fue resuelta/, 'al confirmarse por pago, la excepción sobra');
  await cancelar(gerencia, id, 'El cliente desistió');
  const vivas = await db.select().from(tareas).where(and(eq(tareas.operacionId, id), sql`${tareas.estado} <> 'cancelada'`));
  assert.equal(vivas.length, 0);
  await reservar(gerencia, evento([condor.id], {titulo: 'Boda'}));
});

test('una empresa no toca las operaciones de otra', async () => {
  const a = await montar();
  const b = await montar();
  const {id} = await reservar(a.gerencia, evento([a.salones[0].id]));
  await assert.rejects(registrarPago(b.gerencia, id, 60_000, null), /no existe/);
  await assert.rejects(cancelar(b.gerencia, id, 'x'), /no existe/);
  await assert.rejects(
    a.db.insert(reservas).values({empresaId: b.empresaId, operacionId: id, recursoId: b.salones[0].id, desde: INICIO, hasta: FIN}),
    causa(/foreign key/),
  );
});

test('la bitácora queda encadenada, no se edita y delata una alteración', async () => {
  const {db, empresaId, gerencia, salones: [condor]} = await montar();
  const {id} = await reservar(gerencia, evento([condor.id]));
  await registrarPago(gerencia, id, 60_000, 'Transf. 1');
  const filas = await db.select().from(bitacora).where(eq(bitacora.empresaId, empresaId)).orderBy(bitacora.id);
  assert.deepEqual(filas.map((f) => f.accion), ['reserva_creada', 'pago_registrado', 'operacion_confirmada']);
  assert.equal(filas[0].actorNombre, 'Gabriel');
  assert.deepEqual(await verificarBitacora(gerencia), {ok: true, filas: 3});
  await assert.rejects(db.update(bitacora).set({accion: 'x'}).where(eq(bitacora.id, filas[1].id)), causa(/inmutable/));
  await assert.rejects(db.delete(bitacora).where(eq(bitacora.id, filas[1].id)), causa(/inmutable/));
  // Un administrador de la base apaga el trigger y cambia un monto: la cadena lo delata.
  await db.execute(sql`alter table bitacora disable trigger bitacora_sin_cambios`);
  await db.update(bitacora).set({detalle: {montoCentavos: 1}}).where(eq(bitacora.id, filas[1].id));
  await db.execute(sql`alter table bitacora enable trigger bitacora_sin_cambios`);
  assert.deepEqual(await verificarBitacora(gerencia), {ok: false, desdeId: filas[1].id});
});
