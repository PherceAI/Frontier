import {test} from 'node:test';
import assert from 'node:assert/strict';
import {and, eq, like} from 'drizzle-orm';
import {areas, avisos, operaciones, rutinas, tareas, usuarios} from '../lib/db/schema.ts';
import {verificarBitacora} from '../nucleo/bitacora.ts';
import {actividad, encargosAbiertos, franjas, miTurno, porCobrar} from '../nucleo/consultas.ts';
import {loQueHayEntre} from '../nucleo/cuaderno.ts';
import type {Ctx} from '../nucleo/ctx.ts';
import {encargar, encargosCerrados, guardarRutina, misPedidos, pausarRutina, retirar, rutinasDe} from '../nucleo/encargos.ts';
import {guardarPulsos} from '../nucleo/fuentes.ts';
import {marcarTurno} from '../nucleo/personal.ts';
import {quienPuede} from '../nucleo/pasar.ts';
import {cambiarPiloto} from '../nucleo/piloto.ts';
import {reservar} from '../nucleo/reservas.ts';
import {aprobar, cerrar, devolver, reportar, responder, tomar} from '../nucleo/tareas.ts';
import {revisar} from '../nucleo/vigilante.ts';
import {en, evento, HOY, listo, masHoras, montar} from './ayuda.mts';

// HOY es lunes a las 10:00.
async function casa() {
  const m = await montar();
  const rosa = await m.persona('Rosa Paz', 'empleado', 'limpieza');
  const luis = await m.persona('Luis Vera', 'empleado', 'limpieza', 'bodega');
  const lasAreas = await m.db.select().from(areas).where(eq(areas.empresaId, m.empresaId));
  const area = (c: string) => lasAreas.find((a) => a.clave === c)!.id;
  const a = (c: Ctx, h: number) => en(c, masHoras(HOY, h));
  let vistos: string[] = [];
  /** Lo que dice la Torre en esa vuelta. */
  const pasa = async (h: number) => {
    await revisar(a(m.gerencia, h));
    const todos = await m.db.select({id: avisos.id, nombre: usuarios.nombre, nivel: avisos.nivel, titulo: avisos.titulo}).from(avisos).innerJoin(usuarios, eq(usuarios.id, avisos.usuarioId)).where(eq(avisos.empresaId, m.empresaId));
    const r = todos.filter((x) => !vistos.includes(x.id)).map((x) => `${x.nivel} ${x.nombre.split(' ')[0]}: ${x.titulo}`).sort();
    vistos = todos.map((x) => x.id);
    return r;
  };
  const t = async (id: string) => (await m.db.select().from(tareas).where(eq(tareas.id, id)))[0];
  const op = async (id: string) => (await m.db.select().from(operaciones).where(eq(operaciones.id, id)))[0];
  return {...m, rosa, luis, area, a, pasa, t, op};
}

test('una orden se confirma, se pregunta, se termina y se le avisa a quien la pidió', async () => {
  const {gerencia, rosa, area, a, pasa, t, op} = await casa();
  await marcarTurno(rosa, true);
  const o = await encargar(gerencia, {titulo: ' Cambiar el foco de la 204 ', areaId: area('limpieza'), usuarioId: rosa.actor.id, venceEn: masHoras(HOY, 5)});
  assert.equal(o.a, 'Rosa Paz');
  assert.deepEqual(await pasa(0), ['1 Rosa: Gabriel te encargó «Cambiar el foco de la 204»']);
  assert.deepEqual(await pasa(1), ['1 Rosa: Gabriel espera que confirmes']);
  await tomar(a(rosa, 1.1), o.tareaId);
  assert.equal((await t(o.tareaId)).estado, 'en_proceso');
  assert.deepEqual(await pasa(2), [], 'recién dijo que va: no se le pregunta a cada rato');
  assert.deepEqual(await pasa(4), ['1 Rosa: ¿Ya está «Cambiar el foco de la 204»?']);
  await responder(a(rosa, 4.1), o.tareaId);
  await cerrar(a(rosa, 4.5), o.tareaId, {});
  assert.deepEqual(await pasa(4.6), ['1 Gabriel: Listo: «Cambiar el foco de la 204»']);
  assert.equal((await op(o.id)).estado, 'cerrada');
  assert.equal((await encargosAbiertos(a(gerencia, 5))).length, 0);
  assert.deepEqual((await encargosCerrados(a(gerencia, 5))).map((x) => [x.titulo, x.quien, x.pide]), [['Cambiar el foco de la 204', 'Rosa Paz', 'Gabriel']]);
  assert.ok((await verificarBitacora(gerencia)).ok);
});

test('una orden no se mezcla con los eventos: ni calendario, ni cobros, ni su numeración', async () => {
  const {gerencia, area, a, salones, pasa, op} = await casa();
  const o = await encargar(gerencia, {titulo: 'Regar las plantas', areaId: area('limpieza'), venceEn: masHoras(HOY, 3)});
  const {numero} = await reservar(gerencia, evento([salones[0].id]));
  assert.equal(numero, 1);
  assert.equal((await op(o.id)).numero, -1);
  assert.deepEqual((await franjas(gerencia)).map((f) => f.titulo), ['Congreso Andino']);
  assert.deepEqual((await encargosAbiertos(gerencia)).map((f) => f.titulo), ['Regar las plantas']);
  assert.equal((await loQueHayEntre(gerencia, HOY, masHoras(HOY, 24))).length, 0);
  assert.equal((await porCobrar(gerencia)).length, 0);
  // Pasa su hora: sigue siendo una orden abierta, no un evento que empezó.
  await pasa(4);
  assert.equal((await op(o.id)).estado, 'confirmada');
  assert.ok((await actividad(a(gerencia, 4), 30)).every((x) => x.accion !== 'operacion_empezo'));
});

test('si nadie contesta sube; el plazo corto se espera corto', async () => {
  const {gerencia, rosa, area, pasa} = await casa();
  await marcarTurno(rosa, true);
  await encargar(gerencia, {titulo: 'Secar el piso del lobby', areaId: area('limpieza'), venceEn: masHoras(HOY, 1), critica: true});
  assert.deepEqual(await pasa(0), ['1 Rosa: Gabriel necesita «Secar el piso del lobby»'], 'se le pregunta a una persona, no al área');
  assert.deepEqual(await pasa(0.2), ['1 Rosa: Torre espera que confirmes'], 'a los 12 minutos, un quinto del plazo');
  assert.deepEqual(await pasa(0.4), ['2 Gabriel: Rosa no ha confirmado'], 'no hay nadie más a quien preguntarle');
  assert.deepEqual((await pasa(1.02)).filter((x) => x.startsWith('3')), ['3 Dora: Limpieza no ha confirmado 1 tarea', '3 Gabriel: Limpieza no ha confirmado 1 tarea'], 'es urgente: también lo sabe Dirección');
});

test('lo que no es urgente no despierta a Dirección', async () => {
  const {gerencia, rosa, area, pasa} = await casa();
  await marcarTurno(rosa, true);
  await encargar(gerencia, {titulo: 'Ordenar el cuarto de limpieza', areaId: area('limpieza'), venceEn: masHoras(HOY, 2)});
  for (const h of [0, 0.5, 1, 2.1, 6]) for (const x of await pasa(h)) assert.doesNotMatch(x, /^3|Dora/);
});

test('con el piloto encendido, lo de un evento que nadie toma se lo encarga a quien está en turno con menos trabajo', async () => {
  const {gerencia, pepe, ana, a, t, db, empresaId} = await listo();
  const [bodega] = await db.select().from(areas).where(and(eq(areas.empresaId, empresaId), eq(areas.clave, 'bodega')));
  await marcarTurno(a(pepe, -72), true);
  await marcarTurno(a(ana, -72), true);
  const suya = await encargar(a(gerencia, -72), {titulo: 'Barrer la bodega', areaId: bodega.id, usuarioId: pepe.actor.id, venceEn: a(gerencia, -60).ahora});
  await tomar(a(pepe, -72), suya.tareaId);
  await assert.rejects(cambiarPiloto(pepe, true), /permiso/);
  await cambiarPiloto(gerencia, true);
  assert.equal(await quienPuede(gerencia, bodega.id), ana.actor.id, 'Pepe ya tiene algo');
  for (const h of [-72, -71, -70]) await revisar(a(gerencia, h));
  const vasos = await t('menaje.vasos');
  assert.equal(vasos.tomadaPor, ana.actor.id);
  assert.equal(vasos.tomadaEn, null, 'todavía tiene que decir que va');
  const deQuien = async (clave: string) => (await db.select({nombre: usuarios.nombre}).from(avisos).innerJoin(usuarios, eq(usuarios.id, avisos.usuarioId)).where(and(eq(avisos.empresaId, empresaId), like(avisos.clave, `${clave}%`)))).map((x) => x.nombre);
  assert.deepEqual(await deQuien('silencio:'), [], 'a Gerencia no se la molesta');
  assert.ok((await actividad(a(gerencia, -70), 40)).some((x) => x.accion === 'tarea_asignada' && x.solo));
  for (const h of [-69, -68]) await revisar(a(gerencia, h));
  assert.equal((await t('menaje.vasos')).tomadaPor, pepe.actor.id, 'si no contesta, sigue con otra persona');
  // De noche no se despierta a Gerencia: se entera en la mañana.
  for (const h of [-67, -66, -58]) await revisar(a(gerencia, h));
  assert.ok((await deQuien('silencio:')).includes('Gabriel'), 'y si tampoco, sube');
  await cambiarPiloto(a(gerencia, -66), false);
  assert.ok((await verificarBitacora({db, empresaId} as Ctx)).ok);
});

test('con foto, la orden termina cuando alguien la aprueba, y se puede devolver', async () => {
  const {gerencia, rosa, area, a, op, t} = await casa();
  await marcarTurno(rosa, true);
  const o = await encargar(gerencia, {titulo: 'Dejar lista la terraza', areaId: area('limpieza'), venceEn: masHoras(HOY, 4), evidencia: 'foto'});
  const foto = {archivo: 'a.jpg', tipo: 'image/jpeg', bytes: 10};
  await cerrar(a(rosa, 1), o.tareaId, {foto});
  assert.equal((await op(o.id)).estado, 'confirmada', 'falta mirarla');
  await devolver(a(gerencia, 1.2), o.tareaId, 'Falta recoger las sillas');
  assert.equal((await t(o.tareaId)).estado, 'reconfirmar');
  await cerrar(a(rosa, 2), o.tareaId, {foto: {...foto, archivo: 'b.jpg'}});
  await aprobar(a(gerencia, 2.1), o.tareaId);
  assert.equal((await op(o.id)).estado, 'cerrada');
});

test('retirar una orden cierra lo que estaba trabado; solo quien la pidió o quien manda', async () => {
  const {gerencia, rosa, luis, area, a, op, pasa} = await casa();
  await marcarTurno(rosa, true);
  const o = await encargar(luis, {titulo: 'Prestar la escalera', areaId: area('limpieza'), venceEn: masHoras(HOY, 4)});
  await assert.rejects(encargar(luis, {titulo: 'X', areaId: area('limpieza'), usuarioId: rosa.actor.id, venceEn: masHoras(HOY, 4)}), /al área/);
  assert.deepEqual((await misPedidos(luis)).map((x) => x.titulo), ['Prestar la escalera']);
  await reportar(a(rosa, 0.5), o.tareaId, 'No la encuentro');
  await assert.rejects(retirar(a(rosa, 0.6), o.id), /quien la pidió/);
  await retirar(a(luis, 1), o.id);
  assert.equal((await op(o.id)).estado, 'cancelada');
  assert.deepEqual((await pasa(1.1)).filter((x) => /hace falta/.test(x)), ['1 Rosa: Ya no hace falta «Prestar la escalera»']);
  await assert.rejects(retirar(a(gerencia, 2), o.id), /ya está cerrada/);
  assert.equal((await miTurno(a(rosa, 2))).activas.length, 0);
});

test('lo que falta o no tiene sentido no se guarda', async () => {
  const {gerencia, rosa, area} = await casa();
  const bien = {titulo: 'Algo', areaId: area('limpieza'), venceEn: masHoras(HOY, 1)};
  await assert.rejects(encargar(gerencia, {...bien, titulo: '  '}), /qué hay que hacer/);
  await assert.rejects(encargar(gerencia, {...bien, venceEn: masHoras(HOY, -1)}), /ya pasó/);
  await assert.rejects(encargar(gerencia, {...bien, evidencia: 'numero'}), /cuántos/);
  await assert.rejects(encargar(gerencia, {...bien, usuarioId: gerencia.actor.id}), /equipo/);
  const otra = await montar();
  await assert.rejects(encargar({...otra.gerencia}, bien), /Elige un área/, 'el área es de otra empresa');
  await assert.rejects(guardarRutina(rosa, {titulo: 'A', areaId: area('limpieza'), evidencia: 'confirmacion', dias: [1], desde: '08:00', hasta: '09:00'}), /permiso/);
});

test('una rutina se crea sola cada día que toca, una vez, y no se acumula', async () => {
  const {gerencia, area, a, db, empresaId, pasa} = await casa();
  // Lunes y martes, de 11:00 a 13:00.
  const id = await guardarRutina(gerencia, {titulo: 'Revisar baños del lobby', areaId: area('limpieza'), evidencia: 'confirmacion', puntos: ['Papel', ' Jabón ', 'Papel'], dias: [2, 1], desde: '11:00', hasta: '13:00'});
  const abiertas = () => db.select().from(operaciones).where(and(eq(operaciones.empresaId, empresaId), eq(operaciones.estado, 'confirmada')));
  await pasa(0);
  assert.equal((await abiertas()).length, 0, 'todavía no es la hora');
  await pasa(1); await pasa(1.1); await pasa(2);
  const [hoy] = await abiertas();
  assert.equal(hoy.titulo, 'Revisar baños del lobby');
  assert.deepEqual((await db.select().from(tareas).where(eq(tareas.operacionId, hoy.id)))[0].puntos, ['Papel', 'Jabón']);
  await pasa(25);
  assert.equal((await abiertas()).length, 1, 'la de ayer sigue abierta: no se pide dos veces');
  await cerrar(a(gerencia, 25.5), (await db.select().from(tareas).where(eq(tareas.operacionId, hoy.id)))[0].id, {puntos: ['Papel', 'Jabón']});
  await pasa(49);
  assert.equal((await abiertas()).length, 0, 'el miércoles no toca');
  await pasa(24 * 7 + 1);
  assert.equal((await abiertas()).length, 1, 'el lunes siguiente, sí');
  await pausarRutina(a(gerencia, 24 * 7 + 2), id, false);
  assert.equal((await rutinasDe(gerencia))[0].r.activa, false);
});

test('una rutina que cruza la medianoche es de la noche en que empezó', async () => {
  const {gerencia, area, pasa, db, empresaId} = await casa();
  await guardarRutina(gerencia, {titulo: 'Ronda de noche', areaId: area('mantenimiento'), evidencia: 'confirmacion', dias: [1], desde: '22:00', hasta: '02:00'});
  await pasa(15); // martes 01:00
  const [o] = await db.select().from(operaciones).where(eq(operaciones.empresaId, empresaId));
  assert.equal(o.inicio.toISOString(), '2026-12-08T07:00:00.000Z');
  assert.equal((await db.select().from(rutinas).where(eq(rutinas.empresaId, empresaId)))[0].ultimoDia, '2026-12-07');
});

test('lo urgente de otra aplicación pasa a ser una orden solo con el piloto, y una sola vez', async () => {
  const {gerencia, a, pasa, db, empresaId, area} = await casa();
  const cuenta = (h: number, nivel: string) => guardarPulsos(a(gerencia, h), {aplicaciones: [{id: 'lavanderia', nombre: 'Lavandería', color: '#0a7', url: null, estado: 'ok', pulso: {frase: 'Quedan 40 sábanas', nivel, pendientes: [{clave: 'por-lavar', texto: 'Quedan 40 sábanas por lavar', nivel}]}}]}, () => 'lavanderia');
  const suyas = () => db.select().from(operaciones).where(and(eq(operaciones.empresaId, empresaId), eq(operaciones.origen, 'lavanderia:por-lavar')));
  await cuenta(0, 'urgente');
  await pasa(0);
  assert.equal((await suyas()).length, 0, 'apagado no hace nada');
  await cambiarPiloto(gerencia, true);
  await cuenta(0.1, 'atencion'); await pasa(0.1);
  assert.equal((await suyas()).length, 0, 'solo lo urgente');
  await cuenta(0.2, 'urgente'); await pasa(0.2); await pasa(0.25);
  const [o, ...mas] = await suyas();
  assert.equal(mas.length, 0);
  assert.equal(o.cliente, 'Torre');
  await assert.rejects(encargar(a(gerencia, 0.3), {titulo: 'Lavar', areaId: area('lavanderia'), venceEn: masHoras(HOY, 3), origen: 'lavanderia:por-lavar'}), /ya está encargado/);
  await retirar(a(gerencia, 0.4), o.id);
  await cuenta(1, 'urgente'); await pasa(1);
  assert.equal((await suyas()).length, 1, 'si se retiró, no insiste ese día');
});
