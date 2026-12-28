import {test} from 'node:test';
import assert from 'node:assert/strict';
import {eq} from 'drizzle-orm';
import {areas, avisos, bloqueos, operaciones, tareas, usuarios} from '../lib/db/schema.ts';
import {verificarBitacora} from '../nucleo/bitacora.ts';
import type {Ctx} from '../nucleo/ctx.ts';
import {encargar, misPedidos, retirar} from '../nucleo/encargos.ts';
import {companeros, noLlego, pasar, recibir} from '../nucleo/pasar.ts';
import {marcarTurno} from '../nucleo/personal.ts';
import {asignar, cerrar, destrabar, reportar, responder, tomar} from '../nucleo/tareas.ts';
import {revisar} from '../nucleo/vigilante.ts';
import {en, HOY, montar} from './ayuda.mts';

// Lo que pasa en la vida real cuando alguien pide algo: «no puedo», «en un rato», «le dije a fulano», «nunca subió». HOY es lunes a las 10:00.
async function piso() {
  const m = await montar();
  const carla = await m.persona('Carla Ríos', 'empleado', 'recepcion');
  const nelly = await m.persona('Nelly Sol', 'empleado', 'habitaciones');
  const julio = await m.persona('Julio Mar', 'empleado', 'habitaciones');
  const sara = await m.persona('Sara Luz', 'empleado', 'habitaciones');
  const lasAreas = await m.db.select().from(areas).where(eq(areas.empresaId, m.empresaId));
  const area = (c: string) => lasAreas.find((a) => a.clave === c)!.id;
  /** A los tantos minutos. */
  const a = (c: Ctx, min: number) => en(c, new Date(HOY.getTime() + min * 60_000));
  let vistos: string[] = [];
  const pasa = async (min: number) => {
    await revisar(a(m.gerencia, min));
    const todos = await m.db.select({id: avisos.id, nombre: usuarios.nombre, titulo: avisos.titulo}).from(avisos).innerJoin(usuarios, eq(usuarios.id, avisos.usuarioId)).where(eq(avisos.empresaId, m.empresaId));
    const r = todos.filter((x) => !vistos.includes(x.id)).map((x) => `${x.nombre.split(' ')[0]}: ${x.titulo}`).sort();
    vistos = todos.map((x) => x.id);
    return r;
  };
  const t = async (id: string) => (await m.db.select().from(tareas).where(eq(tareas.id, id)))[0];
  const cuna = (min = 30, desde = 0) => encargar(a(carla, desde), {titulo: 'Subir una cuna a la 305', areaId: area('habitaciones'), venceEn: a(carla, desde + min).ahora});
  for (const p of [carla, nelly, julio, sara]) await marcarTurno(a(p, -60), true);
  return {...m, carla, nelly, julio, sara, area, a, pasa, t, cuna};
}

test('se le pregunta a una sola persona, y quien dijo que va la tiene hasta que otra diga que va', async () => {
  const {carla, nelly, julio, a, pasa, t, cuna, db, empresaId} = await piso();
  const o = await cuna();
  assert.equal(o.a, 'Julio Mar', 'con las manos libres; a igual carga, por orden');
  assert.deepEqual(await pasa(0), ['Julio: Carla necesita «Subir una cuna a la 305»']);
  await tomar(a(julio, 1), o.tareaId);
  // Le salió otra cosa. Decirlo no lo libera: sigue siendo suya.
  const r = await pasar(a(julio, 5), o.tareaId);
  assert.deepEqual(r, {pregunta: 'Nelly Sol', sigue: true});
  let x = await t(o.tareaId);
  assert.deepEqual([x.tomadaPor, x.tomadaEn, x.sigueCon], [nelly.actor.id, null, julio.actor.id]);
  const [p] = await misPedidos(a(carla, 5));
  assert.deepEqual([p.quien, p.confirmada, p.sigue], ['Nelly Sol', false, 'Julio Mar'], 'Carla ve a quién se le pregunta y de quién es');
  await pasa(5);
  await tomar(a(nelly, 6), o.tareaId);
  assert.deepEqual(await pasa(6), ['Julio: Nelly va por «Subir una cuna a la 305»']);
  x = await t(o.tareaId);
  assert.deepEqual([x.tomadaPor, x.sigueCon, x.estado], [nelly.actor.id, null, 'en_proceso']);
  await cerrar(a(nelly, 12), o.tareaId, {});
  assert.deepEqual(await pasa(12), ['Carla: Listo: «Subir una cuna a la 305»']);
  await recibir(a(carla, 14), o.id);
  assert.deepEqual(await misPedidos(a(carla, 15)), [], 'llegó: ya no está en su pantalla');
  assert.ok((await verificarBitacora({db, empresaId} as Ctx)).ok);
});

test('«que vaya fulano» también le pregunta a fulano, y él puede decir que no', async () => {
  const {nelly, julio, sara, carla, area, a, pasa, t, cuna} = await piso();
  const o = await cuna();
  assert.deepEqual((await companeros(julio, [area('habitaciones')])).get(area('habitaciones'))!.map((x) => x.nombre), ['Nelly Sol', 'Sara Luz']);
  await assert.rejects(pasar(a(julio, 1), o.tareaId, carla.actor.id), /no es de esta área/);
  await assert.rejects(pasar(a(nelly, 1), o.tareaId), /ya lo tiene Julio/);
  await pasa(0);
  await pasar(a(julio, 1), o.tareaId, sara.actor.id);
  assert.deepEqual(await pasa(1), ['Sara: Julio no puede con «Subir una cuna a la 305»']);
  assert.equal((await t(o.tareaId)).sigueCon, null, 'Julio nunca dijo que iba');
  assert.deepEqual(await pasar(a(sara, 2), o.tareaId), {pregunta: 'Nelly Sol', sigue: false}, 'a Julio ya no se le pregunta');
});

test('si no contesta, se le insiste una vez y se sigue con otra persona', async () => {
  const {carla, nelly, julio, sara, a, pasa, t, cuna} = await piso();
  const o = await cuna(60);
  await pasa(0);
  assert.deepEqual(await pasa(12), ['Julio: Torre espera que confirmes']);
  assert.deepEqual(await pasa(24), ['Nelly: Carla necesita «Subir una cuna a la 305»']);
  // Llega tarde, pero llega: nadie más dijo que iba.
  await tomar(a(julio, 26), o.tareaId);
  assert.deepEqual(await pasa(26), ['Nelly: Julio va por «Subir una cuna a la 305»']);
  // Se quedó callado después de decir que iba: se le pregunta a otra, pero no deja de ser suya.
  assert.deepEqual(await pasa(43), ['Julio: ¿Ya está «Subir una cuna a la 305»?']);
  await pasa(55);
  const dice = await pasa(67);
  assert.ok(dice.includes('Nelly: Carla necesita «Subir una cuna a la 305»') || dice.includes('Sara: Carla necesita «Subir una cuna a la 305»'), dice.join(' | '));
  assert.equal((await t(o.tareaId)).sigueCon, julio.actor.id);
  assert.equal((await misPedidos(a(carla, 67)))[0].sigue, 'Julio Mar');
  void sara;
});

test('«en un rato» tiene hora: quien la pidió la ve y a esa hora se pregunta', async () => {
  const {carla, julio, a, pasa, t, cuna} = await piso();
  const o = await cuna(60);
  await pasa(0);
  await assert.rejects(tomar(a(julio, 2), o.tareaId, -3), /minutos/);
  await tomar(a(julio, 2), o.tareaId, 20);
  assert.equal((await misPedidos(a(carla, 3)))[0].prometeEn?.getTime(), a(carla, 22).ahora.getTime());
  assert.deepEqual(await pasa(21), []);
  assert.deepEqual(await pasa(22), ['Julio: ¿Ya está «Subir una cuna a la 305»?']);
  await responder(a(julio, 23), o.tareaId);
  assert.deepEqual(await pasa(24), [], 'acaba de contestar');
  assert.deepEqual(await pasa(42), ['Julio: ¿Ya está «Subir una cuna a la 305»?'], 'a mitad de lo que queda');
  // No se puede prometer una hora después del plazo.
  const otra = await cuna(15, 60);
  await tomar(a(julio, 61), otra.tareaId, 45);
  assert.equal((await t(otra.tareaId)).prometeEn?.getTime(), a(carla, 75).ahora.getTime());
});

test('nadie puede: decide Gerencia con un toque, y a quien escogió no se le cambia sola', async () => {
  const {gerencia, carla, nelly, julio, sara, a, pasa, t, cuna, db} = await piso();
  const o = await cuna(60);
  await pasa(0);
  await pasar(a(julio, 1), o.tareaId);
  await pasar(a(nelly, 2), o.tareaId);
  await pasa(2);
  assert.deepEqual(await pasar(a(sara, 3), o.tareaId), {pregunta: null, sigue: false});
  assert.equal((await t(o.tareaId)).estado, 'bloqueada');
  assert.ok((await pasa(3)).includes('Gabriel: Habitaciones: nadie puede ahora'));
  await asignar(a(gerencia, 5), o.tareaId, nelly.actor.id!);
  let x = await t(o.tareaId);
  assert.deepEqual([x.estado, x.tomadaPor, x.tomadaEn], ['pendiente', nelly.actor.id, null]);
  await pasar(a(nelly, 6), o.tareaId);
  x = await t(o.tareaId);
  assert.equal(x.estado, 'bloqueada', 'vuelve a decidir quien la escogió');
  assert.equal((await db.select().from(bloqueos).where(eq(bloqueos.tareaId, o.tareaId))).at(-1)!.motivo, 'Nelly no puede ahora');
  // Alguien se desocupa: no hay que esperar a que Gerencia conteste.
  await pasa(6);
  await tomar(a(sara, 8), o.tareaId);
  x = await t(o.tareaId);
  assert.deepEqual([x.estado, x.tomadaPor], ['en_proceso', sara.actor.id]);
  await pasa(8);
  // «Hoy no se puede»: Carla se entera.
  await retirar(a(gerencia, 10), o.id);
  assert.deepEqual(await pasa(10), ['Carla: Hoy no se puede: «Subir una cuna a la 305»', 'Sara: Ya no hace falta «Subir una cuna a la 305»']);
  assert.equal((await misPedidos(a(carla, 11)))[0].estado, 'cancelada');
  await recibir(a(carla, 12), o.id);
  assert.deepEqual(await misPedidos(a(carla, 13)), []);
});

test('si Gerencia tampoco contesta, Torre vuelve a preguntarles a todos una vez', async () => {
  const {nelly, julio, sara, a, pasa, t, cuna} = await piso();
  const o = await cuna(60);
  await pasa(0);
  for (const [i, p] of [julio, nelly, sara].entries()) await pasar(a(p, i + 1), o.tareaId);
  await pasa(4);
  assert.ok((await pasa(17)).includes('Gabriel: Carla sigue esperando tu respuesta'));
  await pasa(29);
  const x = await t(o.tareaId);
  assert.deepEqual([x.estado, x.tomadaEn, x.noPueden], ['pendiente', null, []]);
  assert.ok(x.tomadaPor);
});

test('a mitad del plazo sin nadie seguro, Gerencia ya lo sabe', async () => {
  const {julio, a, pasa, cuna} = await piso();
  const o = await cuna(60);
  await pasa(0);
  await pasar(a(julio, 20), o.tareaId);
  assert.deepEqual(await pasa(21), ['Nelly: Carla necesita «Subir una cuna a la 305»']);
  assert.ok((await pasa(30)).includes('Gabriel: Busco quién vaya por «Subir una cuna a la 305»'));
  assert.ok(!(await pasa(31)).some((x) => x.startsWith('Gabriel')), 'una sola vez');
});

test('«no ha llegado» vuelve a quien dijo que ya estaba; a la segunda lo ve Gerencia', async () => {
  const {carla, julio, nelly, a, pasa, t, cuna} = await piso();
  const o = await cuna(30);
  await tomar(a(julio, 1), o.tareaId);
  await assert.rejects(noLlego(a(carla, 2), o.id), /en camino/);
  await cerrar(a(julio, 5), o.tareaId, {});
  await pasa(5);
  await assert.rejects(noLlego(a(nelly, 6), o.id), /no lo pediste/);
  assert.deepEqual(await noLlego(a(carla, 28), o.id), {va: 'Julio Mar'});
  assert.deepEqual(await pasa(28), ['Julio: Carla dice que no ha llegado']);
  assert.equal((await t(o.tareaId)).venceEn.getTime(), a(carla, 43).ahora.getTime(), 'hay al menos 15 minutos para ir a ver');
  await tomar(a(julio, 29), o.tareaId);
  await cerrar(a(julio, 31), o.tareaId, {});
  assert.deepEqual(await noLlego(a(carla, 35), o.id), {va: null});
  assert.ok((await pasa(35)).includes('Gabriel: Habitaciones: dijeron que ya estaba, pero no ha llegado'));
  assert.deepEqual((await misPedidos(a(carla, 36)))[0].pasos.map((x) => x.accion).filter((x) => x === 'tarea_reclamada').length, 2);
});

test('si está dañado no se le pregunta a otra persona: lo resuelve Gerencia', async () => {
  const {gerencia, julio, nelly, a, t, cuna} = await piso();
  const o = await cuna(30);
  await reportar(a(julio, 1), o.tareaId, 'No hay cunas');
  await assert.rejects(tomar(a(nelly, 2), o.tareaId), /ayuda de Gerencia/);
  await assert.rejects(pasar(a(julio, 2), o.tareaId), /ya lo está viendo/);
  await destrabar(a(gerencia, 3), o.tareaId, 'Hay una en la 401');
  assert.equal((await t(o.tareaId)).tomadaPor, julio.actor.id, 'vuelve a quien fue a ver');
});

test('quien sale de turno no se la lleva: Torre busca a otra persona', async () => {
  const {julio, nelly, sara, a, pasa, t, cuna} = await piso();
  const o = await cuna(60);
  await pasa(0);
  await tomar(a(julio, 1), o.tareaId);
  await marcarTurno(a(julio, 10), false);
  assert.deepEqual(await pasa(10), ['Nelly: Carla necesita «Subir una cuna a la 305»']);
  await pasar(a(nelly, 11), o.tareaId);
  assert.equal((await t(o.tareaId)).tomadaPor, sara.actor.id);
  // Nadie en turno: no hay a quién preguntarle. Al llegar alguien, se le pregunta.
  await marcarTurno(a(nelly, 12), false);
  await marcarTurno(a(sara, 12), false);
  await pasa(12);
  const x = await t(o.tareaId);
  assert.ok(x.estado === 'bloqueada', 'los que había ya dijeron que no o se fueron: decide Gerencia');
});

test('un turno entero con gente que falla: siempre hay un nombre y nada se queda abierto', async () => {
  const {gerencia, carla, nelly, julio, sara, area, a, t, db, empresaId} = await piso();
  let s = 41;
  const azar = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
  const gente = [nelly, julio, sara];
  const pedidos: {id: string; tareaId: string}[] = [];
  /** Cuándo se le empezó a preguntar a quien se le está preguntando. */
  const desde = new Map<string, {a: string; min: number}>();
  let toques = 0;
  for (let m = 0; m < 260; m++) {
    if (m < 160 && m % 14 === 0) pedidos.push(await encargar(a(carla, m), {titulo: `Pedido ${m}`, areaId: area('habitaciones'), venceEn: a(carla, m + [15, 30, 60][Math.floor(azar() * 3)]).ahora}));
    await revisar(a(gerencia, m));
    for (const p of pedidos) {
      const x = await t(p.tareaId);
      const [op] = await db.select().from(operaciones).where(eq(operaciones.id, p.id));
      if (x.estado === 'verificada') { if (!x.recibidaEn && azar() < 0.4) { if (azar() < 0.15) await noLlego(a(carla, m), p.id); else await recibir(a(carla, m), p.id); } continue; }
      if (op.estado === 'cancelada') continue;
      assert.ok(x.tomadaPor || x.sigueCon || x.estado === 'bloqueada', `minuto ${m}: «${x.titulo}» se quedó sin nadie`);
      if (x.tomadaPor && !x.tomadaEn) {
        assert.ok(!x.noPueden.includes(x.tomadaPor), `minuto ${m}: se le volvió a preguntar a quien ya dijo que no`);
        const ya = desde.get(x.id);
        if (ya?.a !== x.tomadaPor) desde.set(x.id, {a: x.tomadaPor, min: m});
      } else desde.delete(x.id);
      if (azar() > 0.22) continue;
      toques++;
      if (x.estado === 'bloqueada') { if (azar() < 0.5) await asignar(a(gerencia, m), x.id, gente[Math.floor(azar() * 3)].actor.id!); else if (azar() < 0.3) await retirar(a(gerencia, m), p.id); continue; }
      const quien = gente.find((g) => g.actor.id === x.tomadaPor)!;
      const d = azar();
      if (!x.tomadaEn) await (d < 0.5 ? tomar(a(quien, m), x.id, d < 0.2 ? 10 : null) : d < 0.9 ? pasar(a(quien, m), x.id) : reportar(a(quien, m), x.id, 'Está dañado'));
      else await (d < 0.6 ? cerrar(a(quien, m), x.id, {}) : d < 0.8 ? responder(a(quien, m), x.id) : pasar(a(quien, m), x.id));
    }
  }
  assert.ok(toques > 50);
  const quedan = (await db.select().from(tareas).where(eq(tareas.empresaId, empresaId))).filter((x) => !['verificada', 'cancelada'].includes(x.estado));
  assert.ok(quedan.length <= 1, `quedaron ${quedan.length} abiertas`);
  assert.ok((await verificarBitacora({db, empresaId} as Ctx)).ok);
});
