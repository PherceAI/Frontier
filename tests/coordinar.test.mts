import {test} from 'node:test';
import assert from 'node:assert/strict';
import {eq} from 'drizzle-orm';
import {areas} from '../lib/db/schema.ts';
import {comoVa, loQuePaso} from '../lib/pedido.ts';
import {agenda, quienHaceQue} from '../nucleo/agenda.ts';
import {miTurno} from '../nucleo/consultas.ts';
import type {Ctx} from '../nucleo/ctx.ts';
import {encargar, loQueMasPide, misPedidos, yaPedido} from '../nucleo/encargos.ts';
import {entenderPedido} from '../nucleo/entender.ts';
import {parte} from '../nucleo/parte.ts';
import {noLlego, pasar} from '../nucleo/pasar.ts';
import {marcarTurno} from '../nucleo/personal.ts';
import {registrarPago} from '../nucleo/confirmacion.ts';
import {reservar} from '../nucleo/reservas.ts';
import {asignar, cerrar, tomar} from '../nucleo/tareas.ts';
import {revisar} from '../nucleo/vigilante.ts';
import {oidoDe} from '../rubros/index.ts';
import {en, evento, HOY, INICIO, masHoras, montar} from './ayuda.mts';

// Lo que ve cada quien mientras se coordinan: quien va, quien pidió y Gerencia. HOY es lunes a las 10:00 en Guayaquil.
const ZONA = 'America/Guayaquil';

async function piso() {
  const m = await montar();
  const carla = await m.persona('Carla Ríos', 'empleado', 'recepcion');
  const julio = await m.persona('Julio Mar', 'empleado', 'habitaciones');
  const nelly = await m.persona('Nelly Sol', 'empleado', 'habitaciones');
  const lasAreas = await m.db.select().from(areas).where(eq(areas.empresaId, m.empresaId));
  const area = (c: string) => lasAreas.find((a) => a.clave === c)!.id;
  const a = (c: Ctx, min: number) => en(c, new Date(HOY.getTime() + min * 60_000));
  for (const p of [carla, julio, nelly]) await marcarTurno(a(p, -60), true);
  const cuna = () => encargar(carla, {titulo: 'Subir una cuna a la 305', areaId: area('habitaciones'), venceEn: masHoras(HOY, 0.5)});
  const ve = async (min: number) => { const c = a(carla, min); const [p] = await misPedidos(c); return {...comoVa(p, c.ahora, ZONA), paso: p.pasos.map((x) => loQuePaso(x, ZONA))}; };
  const turno = async (p: Ctx, min: number) => (await miTurno(a(p, min))).activas[0] ?? null;
  return {...m, carla, julio, nelly, area, a, cuna, ve, turno, lasAreas};
}

test('quien pidió ve en vivo quién lo tiene, y al final se le pregunta si llegó', async () => {
  const {julio, nelly, carla, a, cuna, ve} = await piso();
  const o = await cuna();
  let v = await ve(0);
  assert.deepEqual([v.dice, v.mano.nombre, v.pregunta], ['Se lo pedí a Julio. Te digo apenas conteste.', 'Julio Mar', null]);
  await tomar(a(julio, 1), o.tareaId, 20);
  v = await ve(2);
  assert.deepEqual([v.dice, v.mano.detalle], ['Julio va a las 10:21. Yo le pregunto.', 'Va a las 10:21']);
  await pasar(a(julio, 5), o.tareaId, nelly.actor.id);
  assert.equal((await ve(5)).dice, 'Julio no puede. Ya le pregunté a Nelly.');
  await tomar(a(nelly, 6), o.tareaId);
  assert.equal((await ve(6)).mano.titulo, 'Lo tiene Nelly');
  await cerrar(a(nelly, 12), o.tareaId, {});
  v = await ve(12);
  assert.deepEqual([v.dice, v.pregunta], ['Nelly dice que ya está. ¿Llegó bien?', 'llego']);
  await noLlego(a(carla, 14), o.id);
  v = await ve(14);
  assert.equal(v.pregunta, null);
  assert.deepEqual(v.paso.filter((x) => !x.startsWith('Le pregunté')), ['Lo pediste', 'Julio va a las 10:21', 'Julio no puede y propuso a Nelly', 'Nelly dijo: yo voy', 'Nelly dijo: ya está', 'Avisaste que no ha llegado']);
});

test('cada quien sabe de quién es y por qué se lo preguntan', async () => {
  const {julio, nelly, a, cuna, turno} = await piso();
  const o = await cuna();
  assert.equal((await turno(julio, 0))!.mia, false, 'preguntarle no la hace suya');
  await tomar(a(julio, 1), o.tareaId);
  assert.equal((await turno(julio, 1))!.mia, true);
  await pasar(a(julio, 5), o.tareaId, nelly.actor.id);
  const [j, n] = [await turno(julio, 5), await turno(nelly, 5)];
  assert.deepEqual([j!.mia, j!.deOtro], [true, false], 'dijo que no puede, pero nadie más ha dicho que va: sigue siendo suya');
  assert.deepEqual([n!.mia, n!.viene], [false, {que: 'pasada', quien: 'Julio Mar', aMi: true}]);
  await tomar(a(nelly, 6), o.tareaId);
  assert.deepEqual([(await turno(julio, 6))?.mia ?? false, (await turno(nelly, 6))!.mia], [false, true]);
});

test('si nadie puede, Gerencia ve a cada persona con lo que contestó y decide con un toque', async () => {
  const {julio, nelly, gerencia, a, cuna, turno, ve} = await piso();
  const o = await cuna();
  await pasar(a(julio, 1), o.tareaId);
  const r = await pasar(a(nelly, 2), o.tareaId);
  assert.equal(r.pregunta, null);
  await revisar(a(gerencia, 2));
  assert.equal((await ve(2)).dice, 'Nadie puede en este momento. Gerencia decide quién va.');
  const g = a(gerencia, 3);
  const x = (await parte(g)).asuntos.find((y) => y.tipo === 'quien')!;
  assert.equal(x.titulo, '¿Quién va por «Subir una cuna a la 305»?');
  assert.match(x.porque, /Lo espera Carla/);
  assert.deepEqual(x.posibles.map((p) => [p.nombre, p.como]).sort(), [['Julio Mar', 'Dijo que no puede ahora'], ['Nelly Sol', 'Dijo que no puede ahora']]);
  await asignar(g, x.tareaIds, x.posibles.find((p) => p.nombre === 'Nelly Sol')!.id);
  assert.ok(!(await parte(a(gerencia, 4))).asuntos.some((y) => y.tipo === 'quien'), 'decidido: ya no espera a Gerencia');
  const n = await turno(nelly, 4);
  assert.deepEqual([n!.mia, n!.encargoJefe], [false, true], 'le llega con el nombre de quien la mandó, y todavía tiene que decir que va');
});

test('si Gerencia escoge a quien había dicho «no puedo», se le vuelve a preguntar', async () => {
  const {julio, nelly, gerencia, carla, a, cuna, turno} = await piso();
  const o = await cuna();
  await tomar(a(julio, 1), o.tareaId);
  await pasar(a(julio, 2), o.tareaId);
  await pasar(a(nelly, 3), o.tareaId);
  await asignar(a(gerencia, 4), o.tareaId, julio.actor.id!);
  const j = await turno(julio, 4);
  assert.deepEqual([j!.mia, j!.encargoJefe], [false, true], 'no se da por hecho que va');
  const [p] = await misPedidos(a(carla, 4));
  assert.equal(comoVa(p, a(carla, 4).ahora, ZONA).mano.titulo, 'Le pregunté a Julio');
  await tomar(a(julio, 5), o.tareaId);
  assert.equal((await turno(julio, 5))!.mia, true);
});

test('el calendario lo ve todo el equipo: qué toca y qué necesita cada evento, sin un precio', async () => {
  const {gerencia, persona, salones} = await montar();
  const [luis, marta] = [await persona('Luis', 'empleado', 'audio'), await persona('Marta', 'empleado', 'lavanderia')];
  const {id} = await reservar(gerencia, evento([salones[0].id], {contacto: '0991234567'}));
  await registrarPago(gerencia, id, 60_000, null);
  await reservar(gerencia, evento([salones[1].id], {titulo: 'Reunión por confirmar', cantidad: 40, inicio: masHoras(INICIO, 26), fin: masHoras(INICIO, 29)}));
  const mes = [HOY, masHoras(HOY, 24 * 30)] as const;
  const lista = await agenda(marta, ...mes);
  assert.deepEqual(lista.map((e) => [e.titulo, e.confirmado]), [['Congreso Andino', true], ['Reunión por confirmar', false]], 'lo que no tiene anticipo se ve, y dice que falta confirmar');
  assert.deepEqual([lista[0].lugares, lista[0].cantidad, lista[0].montaje], [[salones[0].nombre], 150, 'Auditorio']);
  assert.equal(JSON.stringify(lista).match(/centavos|precio|telefono|120000|1200|0991234567/i), null, 'ni precios ni teléfonos');

  const deLuis = (await agenda(luis, ...mes))[0];
  const areasDe = await quienHaceQue(luis, id);
  assert.deepEqual(deLuis.mio.map((t) => t.titulo).sort(), areasDe.find((x) => x.clave === 'audio')!.tareas.map((t) => t.titulo).sort(), 'lo suyo es lo de su área');
  assert.ok(areasDe.length > 1, 'y puede ver lo de las demás para coordinarse');
  const suya = deLuis.mio[0];
  await tomar(en(luis, suya.activaEn), suya.id);
  const una = (await quienHaceQue(marta, id)).flatMap((x) => x.tareas).find((t) => t.id === suya.id)!;
  assert.deepEqual([una.estado, una.quien], ['tiene', 'Luis']);
  assert.deepEqual(await agenda(gerencia, masHoras(HOY, 24 * 60), masHoras(HOY, 24 * 90)), []);
});

test('entiende lo que se pide y aprende a quién de lo que ya se pidió antes', async () => {
  const {carla, cuna, lasAreas, area} = await piso();
  const o = {areas: lasAreas, alias: oidoDe('hotel-eventos'), ahora: HOY, zona: ZONA};
  const solo = entenderPedido('necesito una cuna para la 704', o);
  assert.deepEqual([solo.titulo, solo.areaId, solo.venceEn], ['Una cuna para la 704', null, null], 'si no sabe a quién, no lo inventa');
  await cuna();
  const antes = await yaPedido(carla);
  assert.equal(entenderPedido('una cuna para la 704', o, antes).areaId, area('habitaciones'));
  assert.equal(entenderPedido('a cocina que manden dos sopas', o).areaId, area('cocina'));
  assert.deepEqual(entenderPedido('una cuna para la 704 a las 3 de la tarde', o, antes).venceEn, masHoras(HOY, 5));
  assert.deepEqual((await loQueMasPide(carla)).map((x) => x.titulo), ['Subir una cuna a la 305']);
});
