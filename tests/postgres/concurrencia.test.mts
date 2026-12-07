import {after, before, test} from 'node:test';
import assert from 'node:assert/strict';
import {eq} from 'drizzle-orm';
import {abrirPostgres, type Db} from '../../lib/db/index.ts';
import {reservas, tareas} from '../../lib/db/schema.ts';
import {verificarBitacora} from '../../nucleo/bitacora.ts';
import {registrarPago} from '../../nucleo/confirmacion.ts';
import {crearEmpleado, entrarConPin} from '../../nucleo/personal.ts';
import {reservar} from '../../nucleo/reservas.ts';
import {cerrar} from '../../nucleo/tareas.ts';
import {en, evento, HOY, INICIO, FIN, masHoras, montar} from '../ayuda.mts';
import {hotelEventos} from '../../rubros/hotel-eventos.ts';

let db: Db;
let cerrarDb: () => Promise<void>;
before(async () => ({db, cerrar: cerrarDb} = await abrirPostgres(process.env.TEST_DATABASE_URL!)));
after(() => cerrarDb());
const veinte = <T,>(fn: (i: number) => Promise<T>) => Promise.allSettled(Array.from({length: 20}, (_, i) => fn(i)));
const bien = (r: PromiseSettledResult<unknown>[]) => r.filter((x) => x.status === 'fulfilled').length;

test('20 reservas a la vez del mismo salón: entra exactamente una', async () => {
  const m = await montar(hotelEventos, db);
  const r = await veinte((i) => reservar(m.gerencia, evento([m.salones[0].id], {titulo: `Evento ${i}`})));
  assert.equal(bien(r), 1);
  for (const x of r) if (x.status === 'rejected') assert.match(x.reason.message, /ocupado|acaba de reservar/);
});

test('20 inserciones directas, sin pasar por la aplicación: la base deja una', async () => {
  const m = await montar(hotelEventos, db);
  const {id} = await reservar(m.gerencia, evento([m.salones[1].id], {cantidad: 50}));
  const r = await veinte(async () => db.insert(reservas).values({empresaId: m.empresaId, operacionId: id, recursoId: m.salones[0].id, desde: INICIO, hasta: FIN}));
  assert.equal(bien(r), 1);
});

test('20 cierres a la vez de la misma tarea: uno gana y la bitácora sigue íntegra', async () => {
  const m = await montar(hotelEventos, db);
  const {id} = await reservar(m.gerencia, evento([m.salones[0].id]));
  await registrarPago(m.gerencia, id, 60_000, null);
  const vasos = (await db.select().from(tareas).where(eq(tareas.operacionId, id))).find((t) => t.clave === 'menaje.vasos')!;
  const r = await veinte(() => cerrar(en(m.gerencia, masHoras(INICIO, -71)), vasos.id, {cantidad: 150}));
  assert.equal(bien(r), 1);
  assert.equal((await verificarBitacora(m.gerencia)).ok, true);
});

test('20 PIN equivocados a la vez no dan más de 5 intentos', async () => {
  const m = await montar(hotelEventos, db);
  const p = await crearEmpleado(m.gerencia, {nombre: 'Pepe', usuario: 'pepe', areaIds: []}).catch((e) => e);
  assert.match(p.message, /área/);
  const area = (await db.query.areas.findFirst({where: (a, {eq}) => eq(a.empresaId, m.empresaId)}))!;
  const {pin} = await crearEmpleado(m.gerencia, {nombre: 'Pepe', usuario: 'pepe', areaIds: [area.id]});
  const {codigo} = (await db.query.empresas.findFirst({where: (e, {eq}) => eq(e.id, m.empresaId)}))!;
  const malo = pin === '9999' ? '9998' : '9999';
  const r = await veinte(() => entrarConPin(db, {codigo, usuario: 'pepe', pin: malo}, HOY));
  const mensajes = r.map((x) => (x.status === 'rejected' ? x.reason.message : 'entró'));
  assert.equal(mensajes.filter((x) => /incorrecto/.test(x)).length, 5);
  assert.equal(mensajes.filter((x) => /espera/i.test(x)).length, 15);
});
