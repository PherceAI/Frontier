import {test} from 'node:test';
import assert from 'node:assert/strict';
import {eq} from 'drizzle-orm';
import {evidencias, tareas} from '../lib/db/schema.ts';
import {cumplimiento, expediente, miTurno} from '../nucleo/consultas.ts';
import {respondida} from '../nucleo/cumplimiento.ts';
import {mando} from '../nucleo/mando.ts';
import {marcarTurno} from '../nucleo/personal.ts';
import {aprobar, asignar, atender, cerrar, destrabar, devolver, reportar, responder, tomar} from '../nucleo/tareas.ts';
import {recordar, revisar} from '../nucleo/vigilante.ts';
import {listo} from './ayuda.mts';

// El evento es el viernes a las 18:00. El menaje se activa el martes a las 18:00 (-72) y vence el miércoles a las 18:00 (-48).

const FOTO = {archivo: 'a.jpg', tipo: 'image/jpeg', bytes: 10};
const OTRAS = ['menaje.platos', 'menaje.cubiertos', 'menaje.sillas'];

/** Pepe en turno y solo «Contar vasos» pendiente en Bodega. `pasa` da una vuelta y devuelve lo nuevo que habla de gente o de vasos. */
async function unaSola() {
  const m = await listo();
  await marcarTurno(m.a(m.pepe, -73), true);
  for (const c of OTRAS) await cerrar(m.a(m.pepe, -72), (await m.t(c)).id, {cantidad: 150});
  const pasa = async (h: number) => { await revisar(m.a(m.gerencia, h)); return (await m.nuevos()).filter((x) => !x.includes('áreas sin nadie') && !x.includes('Cocina')); };
  const vasos = (await m.t('menaje.vasos')).id;
  return {...m, pasa, vasos};
}

test('si nadie se hace cargo, vuelve a preguntar al área y después lo sabe Gerencia', async () => {
  const {pasa} = await unaSola();
  assert.deepEqual(await pasa(-72), ['1 Pepe: Contar vasos']);
  assert.deepEqual(await pasa(-71.1), [], 'todavía es pronto para insistir');
  assert.deepEqual(await pasa(-71), ['1 Pepe: ¿Quién se encarga?']);
  assert.deepEqual(await pasa(-70.5), []);
  assert.deepEqual(await pasa(-70), ['2 Gabriel: Nadie se ha hecho cargo en Bodega']);
  assert.deepEqual(await pasa(-69.5), [], 'no lo repite en cada vuelta');
});

test('cerca del evento espera 15 minutos, no una hora', async () => {
  const {db, id, gerencia, persona, a, nuevos} = await listo();
  const luis = await persona('Luis', 'empleado', 'audio');
  await marcarTurno(a(luis, -24), true);
  for (const h of [-24, -23.8, -23.74, -23.5]) await revisar(a(gerencia, h));
  assert.deepEqual((await nuevos()).filter((x) => /Luis|Audio/.test(x)), ['1 Luis: Verificar pilas de repuesto', '1 Luis: ¿Quién se encarga?', '2 Gabriel: Nadie se ha hecho cargo en Audio y video']);
  assert.ok((await db.select().from(tareas).where(eq(tareas.operacionId, id))).length);
});

test('a quien se hizo cargo no se le insiste; en el último tercio se le pregunta cómo va', async () => {
  const {pasa, pepe, vasos, a} = await unaSola();
  await tomar(a(pepe, -71.5), vasos);
  for (const h of [-71.5, -70, -68]) assert.deepEqual(await pasa(h), []);
  await marcarTurno(a(pepe, -65), false);
  await marcarTurno(a(pepe, -58), true);
  assert.deepEqual(await pasa(-56), ['1 Pepe: ¿Cómo vas con «Contar vasos»?']);
  await responder(a(pepe, -55.9), vasos);
  assert.deepEqual(await pasa(-55), [], 'respondió: se le deja trabajar');
  assert.deepEqual(await pasa(-53), []);
});

test('si se hizo cargo y luego no responde, lo sabe Gerencia', async () => {
  const {pasa, pepe, vasos, a} = await unaSola();
  await tomar(a(pepe, -71.5), vasos);
  await marcarTurno(a(pepe, -65), false);
  await marcarTurno(a(pepe, -58), true);
  await pasa(-56);
  assert.deepEqual(await pasa(-55), ['1 Pepe: ¿Sigues con «Contar vasos»?']);
  assert.deepEqual(await pasa(-54), ['2 Gabriel: Pepe no ha respondido']);
});

test('al pasarse la hora se le pregunta a la persona, no solo se avisa a Gerencia', async () => {
  const {pasa, pepe, vasos, a} = await unaSola();
  await marcarTurno(a(pepe, -71), false);
  await marcarTurno(a(pepe, -50), true);
  await tomar(a(pepe, -49.6), vasos);
  await pasa(-49.5);
  assert.deepEqual(await pasa(-47.9), ['1 Pepe: Se pasó la hora de «Contar vasos»', '2 Gabriel: Bodega no ha confirmado 1 tarea']);
});

test('quien llega segundo se entera de que ya la tomaron; si el otro salió de turno, puede tomarla', async () => {
  const {t, pepe, ana, vasos, a} = await unaSola();
  await marcarTurno(a(ana, -71), true);
  await tomar(a(pepe, -71), vasos);
  await assert.rejects(tomar(a(ana, -70.9), vasos), /Pepe ya se encarga/);
  await marcarTurno(a(pepe, -70), false);
  await tomar(a(ana, -69), vasos);
  assert.equal((await t('menaje.vasos')).tomadaPor, ana.actor.id);
});

test('Gerencia se la encarga a alguien, que tiene que confirmar', async () => {
  const {pasa, t, gerencia, pepe, ana, vasos, a} = await unaSola();
  await pasa(-72);
  await assert.rejects(asignar(a(pepe, -71.5), vasos, ana.actor.id!), /permiso/);
  await asignar(a(gerencia, -71.5), vasos, ana.actor.id!);
  assert.deepEqual(await pasa(-71.4), ['1 Ana: Gabriel te encargó «Contar vasos»']);
  assert.deepEqual(await pasa(-70.5), ['1 Ana: Gabriel espera que confirmes'], 'a Pepe ya no se le pregunta');
  assert.deepEqual(await pasa(-69.5), ['2 Gabriel: Ana no ha confirmado']);
  await tomar(a(ana, -69.4), vasos);
  assert.deepEqual([(await t('menaje.vasos')).estado, await pasa(-68)], ['en_proceso', []]);
});

test('se puede encargar a alguien de otra área: la ve y la cierra; sus compañeros no', async () => {
  const {gerencia, persona, vasos, a} = await unaSola();
  const luis = await persona('Luis', 'empleado', 'audio');
  const lara = await persona('Lara', 'empleado', 'audio');
  await assert.rejects(tomar(a(luis, -71), vasos), /otra área/);
  await asignar(a(gerencia, -71), vasos, luis.actor.id!);
  assert.deepEqual((await miTurno(a(luis, -71))).activas.map((x) => x.t.titulo), ['Contar vasos']);
  assert.deepEqual((await miTurno(a(lara, -71))).activas, []);
  await assert.rejects(cerrar(a(lara, -71), vasos, {cantidad: 150}), /otra área/);
  await cerrar(a(luis, -70), vasos, {cantidad: 150});
});

test('encargarla a otra persona también responde a quien pidió ayuda', async () => {
  const {t, gerencia, pepe, ana, vasos, a, nuevos} = await unaSola();
  await reportar(a(pepe, -71), vasos, 'No alcanzo a tiempo');
  await nuevos();
  await asignar(a(gerencia, -70.9), vasos, ana.actor.id!);
  assert.deepEqual(await nuevos(), ['1 Ana: Gabriel te encargó «Contar vasos»', '1 Pepe: Gabriel respondió']);
  assert.equal((await t('menaje.vasos')).estado, 'pendiente');
});

test('al salir deja al relevo lo que vence pronto, con su nota, y conserva lo que puede esperar', async () => {
  const {t, pepe, ana, vasos, a, nuevos} = await unaSola();
  await tomar(a(pepe, -70), vasos);
  await marcarTurno(a(pepe, -66), false);
  assert.equal((await t('menaje.vasos')).tomadaPor, pepe.actor.id, 'vence en 18 h: mañana la sigue él');
  await marcarTurno(a(pepe, -58), true);
  await marcarTurno(a(ana, -53), true);
  await nuevos();
  await marcarTurno(a(pepe, -52), false, 'Conté 80. Faltan los del estante alto');
  const v = await t('menaje.vasos');
  assert.deepEqual([v.estado, v.tomadaPor, v.relevo], ['pendiente', null, 'Pepe: Conté 80. Faltan los del estante alto']);
  assert.deepEqual(await nuevos(), ['1 Ana: Pepe te deja «Contar vasos»']);
});

test('sin nadie en turno no insiste en vano; al llegar alguien, el plazo para responder empieza de cero', async () => {
  const {gerencia, pepe, a, nuevos} = await listo();
  const deArea = async (h: number) => { await revisar(a(gerencia, h)); return (await nuevos()).filter((x) => /encarga|cargo|Bodega/.test(x)); };
  await deArea(-72);
  assert.deepEqual(await deArea(-60), []);
  await marcarTurno(a(pepe, -59), true);
  assert.deepEqual(await deArea(-58.5), []);
  assert.deepEqual(await deArea(-58), ['1 Pepe: ¿Quién se encarga?']);
});

test('si llega el último tercio y no hay nadie en turno, Gerencia lo sabe a tiempo para mover a alguien', async () => {
  const {gerencia, a, nuevos} = await listo();
  await revisar(a(gerencia, -72));
  await nuevos();
  await revisar(a(gerencia, -56));
  assert.ok((await nuevos()).includes('2 Gabriel: Bodega no tiene a nadie en turno'));
});

test('una foto no cierra sola: la mira otra persona, que la aprueba o la devuelve', async () => {
  const {db, t, gerencia, persona, a, nuevos} = await listo();
  const mario = await persona('Mario', 'empleado', 'montaje');
  await marcarTurno(a(mario, -3), true);
  const {id} = await t('salon.montaje');
  await cerrar(a(mario, -2), id, {foto: FOTO});
  assert.deepEqual([(await t('salon.montaje')).porRevisar, await nuevos()], [true, ['1 Gabriel: Mira la foto de «Montaje final de Salón Cóndor»']]);
  await assert.rejects(aprobar(a(mario, -2), id), /permiso/);
  await assert.rejects(devolver(a(gerencia, -1.9), id, ' '), /qué falta/);

  await devolver(a(gerencia, -1.9), id, 'Faltan 10 sillas en la fila del fondo');
  const v = await t('salon.montaje');
  assert.deepEqual([v.estado, v.nota, v.tomadaPor, v.cerradaPor, v.porRevisar], ['reconfirmar', 'Faltan 10 sillas en la fila del fondo', mario.actor.id, null, false]);
  assert.deepEqual(await nuevos(), ['1 Mario: Falta un detalle en «Montaje final de Salón Cóndor»']);

  await cerrar(a(mario, -1.5), id, {foto: {...FOTO, archivo: 'b.jpg'}});
  await aprobar(a(gerencia, -1.4), id);
  const fin = await t('salon.montaje');
  assert.deepEqual([fin.estado, fin.porRevisar, fin.revisadaPor], ['verificada', false, gerencia.actor.id]);
  assert.equal((await db.select().from(evidencias).where(eq(evidencias.tareaId, id))).length, 2, 'la primera foto no se pierde');
  await assert.rejects(aprobar(a(gerencia, -1), id), /ya se revisó/);
});

test('la foto que toma Gerencia no necesita que Gerencia la revise', async () => {
  const {t, gerencia, a} = await listo();
  await cerrar(a(gerencia, -2), (await t('salon.montaje')).id, {foto: FOTO});
  assert.equal((await t('salon.montaje')).porRevisar, false);
});

test('devolver con la hora encima da un plazo nuevo, sin pasarse del inicio', async () => {
  const {t, gerencia, persona, a} = await listo();
  const mario = await persona('Mario', 'empleado', 'montaje');
  const {id} = await t('salon.montaje');
  await cerrar(a(mario, -1), id, {foto: FOTO});
  await devolver(a(gerencia, -0.9), id, 'Torcido');
  assert.deepEqual((await t('salon.montaje')).venceEn, a(gerencia, 0).ahora);
});

test('de noche el plazo para corregir cuenta desde que suena el aviso', async () => {
  const {t, gerencia, persona, a} = await listo();
  const julio = await persona('Julio', 'empleado', 'limpieza');
  const {id, puntos} = await t('salon.limpieza');
  await cerrar(a(julio, -20), id, {puntos});
  // Son las 23:00 y Julio ya no está: le suena a las 07:00 y tiene dos horas.
  await devolver(a(gerencia, -19), id, 'Quedó basura junto a la tarima');
  assert.deepEqual((await t('salon.limpieza')).venceEn, a(gerencia, -9).ahora);
});

test('lo crítico no se marca sin mirar: hay que confirmar cada punto', async () => {
  const {t, persona, a} = await listo();
  const luis = await persona('Luis', 'empleado', 'audio');
  const pilas = await t('audio.pilas');
  assert.ok(pilas.puntos.length >= 2);
  await assert.rejects(cerrar(a(luis, -20), pilas.id, {}), /cada punto/);
  await assert.rejects(cerrar(a(luis, -20), pilas.id, {puntos: pilas.puntos.slice(1)}), /cada punto/);
  await cerrar(a(luis, -20), pilas.id, {puntos: pilas.puntos});
  assert.equal((await t('audio.pilas')).estado, 'verificada');
});

test('Gerencia también responde: si alguien espera ayuda se le insiste, y después lo sabe el Dueño', async () => {
  const {pasa, pepe, vasos, a} = await unaSola();
  await cerrar(a(pepe, -72), vasos, {cantidad: 120});
  assert.deepEqual(await pasa(-72), ['2 Gabriel: Bodega: faltan 30 vasos']);
  assert.deepEqual(await pasa(-71), ['2 Gabriel: Pepe sigue esperando tu respuesta']);
  assert.deepEqual(await pasa(-70), ['2 Dora: Gerencia no ha respondido a Bodega']);
  assert.deepEqual(await pasa(-69.5), []);
});

test('con «Lo estoy viendo» la persona sabe que la leyeron y no se escala al Dueño', async () => {
  const {pasa, gerencia, pepe, vasos, a} = await unaSola();
  await cerrar(a(pepe, -72), vasos, {cantidad: 120});
  await pasa(-72);
  await assert.rejects(atender(a(pepe, -71.6), vasos), /permiso/);
  await atender(a(gerencia, -71.5), vasos);
  assert.deepEqual(await pasa(-71.4), ['1 Pepe: Gabriel lo está viendo']);
  for (const h of [-71, -70, -69.5]) assert.deepEqual(await pasa(h), []);
  assert.deepEqual(await pasa(-67.5), [], 'a las 22:30 no');
  assert.deepEqual((await pasa(-59)).filter((x) => x.includes('vasos')), ['2 Gabriel: Sigue abierto: faltan 30 vasos'], 'pero a la mañana no se olvida');
});

test('preguntar a mano también espera respuesta', async () => {
  const {pasa, t, gerencia, pepe, id, vasos, a} = await unaSola();
  await tomar(a(pepe, -71.9), vasos);
  await recordar(a(gerencia, -71), id, 'area', 'bodega');
  assert.deepEqual(await pasa(-71), ['1 Pepe: Gabriel te pregunta cómo vas']);
  assert.deepEqual((await t('menaje.vasos')).preguntaEn, a(gerencia, -71).ahora);
  assert.deepEqual(await pasa(-70), ['1 Pepe: ¿Sigues con «Contar vasos»?']);
});

test('una hora antes pasa lista: dice qué falta y quién lo tiene, o que todo está listo', async () => {
  const {db, id, t, gerencia, persona, a, nuevos} = await listo();
  const mario = await persona('Mario', 'empleado', 'montaje');
  await marcarTurno(a(mario, -3), true);
  const cierra = async (menos: string[]) => {
    for (const x of await db.select().from(tareas).where(eq(tareas.operacionId, id))) {
      if (!menos.includes(x.clave) && x.estado !== 'verificada') await cerrar(a(gerencia, -1.5), x.id, {cantidad: x.cantidadRequerida ?? undefined, puntos: x.puntos, foto: FOTO});
    }
  };
  await cierra(['salon.montaje']);
  await tomar(a(mario, -1.5), (await t('salon.montaje')).id);
  await nuevos();
  await revisar(a(gerencia, -1));
  assert.deepEqual((await nuevos()).filter((x) => x.startsWith('3')), ['3 Dora: «Congreso Andino» empieza en 1 h y falta 1 cosa', '3 Gabriel: «Congreso Andino» empieza en 1 h y falta 1 cosa']);
  await revisar(a(gerencia, -0.98));
  assert.deepEqual((await nuevos()).filter((x) => !x.includes('Mario')), [], 'lo que ya dijo la lista no se repite como atraso');
  await cierra([]);
  await revisar(a(gerencia, -0.9));
  await revisar(a(gerencia, -0.8));
  assert.deepEqual(await nuevos(), ['1 Dora: Todo listo para «Congreso Andino»', '1 Gabriel: Todo listo para «Congreso Andino»']);
});

test('el registro cuenta lo hecho a tiempo por área y por persona', async () => {
  const {gerencia, pepe, ana, vasos, a} = await unaSola();
  await cerrar(a(ana, -47), vasos, {cantidad: 150});
  const c = await cumplimiento(a(gerencia, -40));
  assert.deepEqual(c.areas.find((x) => x.clave === 'bodega'), {clave: 'bodega', nombre: 'Bodega', hechas: 4, aTiempo: 3, atrasadas: 0});
  assert.deepEqual(c.areas.find((x) => x.clave === 'cocina')?.atrasadas, 1);
  assert.deepEqual([pepe, ana].map((p) => c.personas.get(p.actor.id!)), [{hechas: 3, aTiempo: 3}, {hechas: 1, aTiempo: 0}]);
});

test('varias tareas a la misma persona son un solo encargo', async () => {
  const {t, gerencia, ana, a, nuevos} = await listo();
  const ids = await Promise.all(['menaje.vasos', ...OTRAS].map(async (c) => (await t(c)).id));
  await asignar(a(gerencia, -71), ids, ana.actor.id!);
  assert.deepEqual(await nuevos(), ['1 Ana: Gabriel te encargó 4 tareas']);
  assert.equal((await t('menaje.sillas')).tomadaPor, ana.actor.id);
});

test('resuelta la ayuda, la tarea vuelve a quien la pidió si sigue en turno', async () => {
  const {t, gerencia, pepe, ana, vasos, a, pasa} = await unaSola();
  await marcarTurno(a(ana, -71.5), true);
  await cerrar(a(pepe, -71), vasos, {cantidad: 120});
  await destrabar(a(gerencia, -70.9), vasos, 'Llegan 30 mañana');
  assert.deepEqual([(await t('menaje.vasos')).tomadaPor, (await t('menaje.vasos')).tomadaEn], [pepe.actor.id, null]);
  await pasa(-70.8);
  assert.deepEqual(await pasa(-69.8), ['1 Pepe: Gabriel espera que confirmes'], 'a Ana no se le pregunta');
});

test('si quien sale no tiene quién le siga, Gerencia lo sabe en ese momento', async () => {
  const {t, persona, a, nuevos} = await listo();
  const luis = await persona('Luis', 'empleado', 'audio');
  await marcarTurno(a(luis, -24), true);
  await tomar(a(luis, -24), (await t('audio.pilas')).id);
  // Sale a las 21:30 y la tarea vence a las 09:00.
  await marcarTurno(a(luis, -20.5), false);
  assert.deepEqual(await nuevos(), ['2 Gabriel: Luis salió y nadie sigue «Verificar pilas de repuesto»']);
});

test('lo que va a vencer de madrugada se dice la tarde anterior', async () => {
  const {gerencia, a, nuevos} = await listo();
  // Pilas: de jueves 18:00 a viernes 9:00. El último tercio cae a las 4:00.
  await revisar(a(gerencia, -23));
  assert.ok(!(await nuevos()).some((x) => x.includes('Audio')));
  await revisar(a(gerencia, -22));
  assert.ok((await nuevos()).includes('2 Gabriel: Audio y video no tiene a nadie en turno'));
});

test('de noche solo despierta lo que empieza pronto; lo demás se dice a las 7:00 con la hora correcta', async () => {
  const {db, gerencia, a, nuevos, t} = await listo();
  await db.update(tareas).set({venceEn: a(gerencia, -14).ahora}).where(eq(tareas.id, (await t('audio.pilas')).id));
  await revisar(a(gerencia, -22));
  await nuevos();
  for (const h of [-16, -11.9]) { await revisar(a(gerencia, h)); assert.deepEqual(await nuevos(), []); }
  await revisar(a(gerencia, -11));
  assert.ok((await nuevos()).includes('3 Dora: Audio y video no ha confirmado 1 tarea'));
});

test('se pueden tomar varias de un toque; las que ya tiene otro se quedan con él', async () => {
  const {t, pepe, ana, a} = await listo();
  await marcarTurno(a(pepe, -72), true);
  await marcarTurno(a(ana, -72), true);
  const ids = await Promise.all(['menaje.vasos', ...OTRAS].map(async (c) => (await t(c)).id));
  await tomar(a(ana, -71.9), ids[0]);
  await tomar(a(pepe, -71.8), ids);
  assert.deepEqual([(await t('menaje.vasos')).tomadaPor, (await t('menaje.sillas')).tomadaPor], [ana.actor.id, pepe.actor.id]);
});

test('quien coordina ve quién la tiene, quién calla, qué foto falta mirar y a quién puede mover', async () => {
  const {id, t, gerencia, pepe, ana, vasos, a, pasa, persona} = await unaSola();
  const luz = async (h: number, clave = 'menaje.vasos') => (await mando(a(gerencia, h))).vuelos[0].luces.find((l) => l.clave === clave)!;
  await pasa(-72);
  assert.deepEqual([(await luz(-71)).callada, (await luz(-70)).callada], [false, true]);
  assert.match((await mando(a(gerencia, -70))).vuelos[0].motivo!, /nadie responde por «Contar vasos»/);
  await asignar(a(gerencia, -69.9), vasos, ana.actor.id!);
  assert.deepEqual([(await luz(-69.8)).quien, (await luz(-69.8)).confirmada, (await luz(-69.8)).callada], ['Ana', false, false]);
  await tomar(a(ana, -69.7), vasos);
  assert.deepEqual([(await luz(-69.6)).confirmada, (await luz(-69.6)).respuestaEn], [true, a(ana, -69.7).ahora]);
  const {gente} = await mando(a(gerencia, -69.6));
  assert.deepEqual(gente.map((p) => [p.nombre, p.enTurno, p.areas]), [['Ana', false, ['bodega']], ['Pepe', true, ['bodega']]]);
  const mario = await persona('Mario', 'empleado', 'montaje');
  await cerrar(a(mario, -2), (await t('salon.montaje')).id, {foto: FOTO});
  assert.equal((await luz(-2, 'salon.montaje')).porRevisar, true);
  const e = await expediente(a(gerencia, -2), id);
  assert.deepEqual([e.tareas.find((x) => x.id === vasos)?.quien, e.tareas.find((x) => x.clave === 'salon.montaje')?.quien], ['Ana', 'Mario']);
});

test('si el programa estuvo apagado, al volver avisa primero y reclama después', async () => {
  const {pepe, vasos, a, pasa} = await unaSola();
  await tomar(a(pepe, -71), vasos);
  await reportar(a(pepe, -56), vasos, 'Faltan 30 vasos');
  // Nadie revisó durante tres horas.
  assert.deepEqual(await pasa(-53), ['2 Gabriel: Bodega: faltan 30 vasos'], 'todavía no puede estar «esperando su respuesta»');
  assert.deepEqual(await pasa(-52.5), []);
  assert.deepEqual(await pasa(-52), ['2 Gabriel: Pepe sigue esperando tu respuesta']);
});

test('de un área vacía se avisa una vez, no dos el mismo minuto', async () => {
  const {pepe, gerencia, a, nuevos} = await unaSola();
  await marcarTurno(a(pepe, -71.5), false);
  await nuevos();
  await revisar(a(gerencia, -55));
  assert.deepEqual((await nuevos()).filter((x) => x.startsWith('2 Gabriel')).sort(), ['2 Gabriel: Bodega no tiene a nadie en turno', '2 Gabriel: Cocina no tiene a nadie en turno']);
});

test('quien contesta antes de que suene la pregunta ya contestó', async () => {
  const {gerencia, ana, vasos, t, a, pasa, nuevos} = await unaSola();
  await asignar(a(gerencia, -68), vasos, ana.actor.id!);
  await nuevos();
  assert.equal((await t('menaje.vasos')).preguntaEn!.getTime(), a(ana, -59).ahora.getTime(), 'son las 22:00: a Ana le suena a las 07:00');
  await tomar(a(ana, -67.5), vasos);
  const tarea = await t('menaje.vasos');
  assert.equal(respondida(tarea), true);
  assert.deepEqual(tarea.respuestaEn, a(ana, -67.5).ahora);
  assert.deepEqual(await pasa(-57.5), [], 'por la mañana no se le insiste');
});
