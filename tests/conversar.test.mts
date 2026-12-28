import {test} from 'node:test';
import assert from 'node:assert/strict';
import {and, eq} from 'drizzle-orm';
import {areas, operaciones, tareas} from '../lib/db/schema.ts';
import {horaLocal, fechaLocal} from '../lib/fechas.ts';
import {conversar} from '../nucleo/conversar.ts';
import {encargar} from '../nucleo/encargos.ts';
import {entender, type Oido} from '../nucleo/entender.ts';
import {fuentesDe, guardarPulsos, loMioEnOtras, sinPulsos, Pulsos} from '../nucleo/fuentes.ts';
import {cuantoEspera, parte} from '../nucleo/parte.ts';
import {marcarTurno} from '../nucleo/personal.ts';
import {cambiarPiloto, ponerDeFuentes} from '../nucleo/piloto.ts';
import {reportar} from '../nucleo/tareas.ts';
import {hotelEventos} from '../rubros/hotel-eventos.ts';
import {en, HOY, listo, masHoras, montar} from './ayuda.mts';

const ZONA = 'America/Guayaquil';
const oido: Oido = {
  // Lunes, 10:00.
  ahora: HOY, zona: ZONA, alias: hotelEventos.oido!, fuentes: [{clave: 'lavanderia', nombre: 'Lavandería'}, {clave: 'examenes', nombre: 'Evaluaciones'}],
  personas: [{id: 'rosa', nombre: 'Rosa Paz', areas: ['limpieza']}, {id: 'jose1', nombre: 'José Mora', areas: ['bodega']}, {id: 'jose2', nombre: 'José Luna', areas: ['cocina']}],
  areas: hotelEventos.areas.map((a) => ({...a, id: a.clave})),
};

/** «título | a quién | área | cuándo | urgente y foto» */
const orden = (texto: string) => {
  const e = entender(texto, oido);
  assert.equal(e.tipo, 'orden', texto);
  if (e.tipo !== 'orden') return '';
  const {borrador: b} = e;
  return [b.titulo, b.usuarioId ?? '-', b.areaId ?? '-', b.dijoHora ? `${fechaLocal(b.venceEn, ZONA).slice(5)} ${horaLocal(b.venceEn, ZONA)}` : '-', b.critica && 'urgente', b.evidencia === 'foto' && 'foto', e.dudas.length && `${e.dudas.length} dudas`].filter(Boolean).join(' | ');
};

test('entiende una orden dicha como la diría cualquiera', () => {
  for (const [dicho, sale] of [
    ['Encárgale a Rosa limpiar el lobby para las 5', 'Limpiar el lobby | rosa | limpieza | 12-07 17:00'],
    ['encargale a rosa que limpie el lobby a las 11:30', 'Limpiar el lobby | rosa | limpieza | 12-07 11:30'],
    ['Dile a cocina que prepare 20 desayunos mañana a las 7 am', 'Preparar 20 desayunos | - | cocina | 12-08 07:00'],
    ['Torre, pídele a los de mantenimiento que cambien el foco de la 204 en media hora', 'Cambiar el foco de la 204 | - | mantenimiento | 12-07 10:30'],
    ['manda a lavandería a recoger las toallas de la piscina, urgente', 'Recoger las toallas de la piscina | - | lavanderia | - | urgente'],
    ['Revisar los baños del lobby y mandar foto antes de las 3 de la tarde', 'Revisar los baños del lobby | - | recepcion | 12-07 15:00 | foto'],
    ['que José cuente las sillas el viernes', 'Contar las sillas | - | - | 12-11 18:00 | 2 dudas'],
    ['que José Luna cuente las sillas el viernes a las 9', 'Contar las sillas | jose2 | cocina | 12-11 09:00'],
    ['Hay que regar las plantas', 'Regar las plantas | - | - | -'],
    ['encárgale a Rosa', 'rosa | limpieza | -'],
  ]) assert.equal(orden(dicho), sale, dicho);
});

test('distingue una pregunta de una orden', () => {
  const es = (t: string) => { const e = entender(t, oido); return [e.tipo, 'areaId' in e ? e.areaId : 'usuarioId' in e ? e.usuarioId : 'clave' in e ? e.clave : 'dias' in e ? `${e.desde}+${e.dias}` : null].filter(Boolean).join(' '); };
  for (const [t, sale] of [
    ['¿Quién está en turno?', 'turno'], ['quién está en cocina', 'turno cocina'], ['¿Qué falta?', 'falta'], ['que falta en limpieza', 'falta limpieza'], ['¿Cómo va Rosa?', 'persona rosa'],
    ['¿Cómo va la lavandería?', 'area lavanderia'], ['evaluaciones', 'fuente examenes'], ['¿Qué hay mañana?', 'eventos 1+1'], ['eventos de esta semana', 'eventos 0+7'], ['¿Quién debe?', 'cobro'],
    ['¿Cuánto debemos?', 'dinero'], ['¿Cuánto les debemos a los proveedores?', 'dinero'], ['¿Cuánta plata hay en la bodega?', 'dinero bodega'], ['¿Cuánto vale lo de la bodega?', 'dinero bodega'], ['¿Cuánto falta por cobrar?', 'cobro'],
    ['¿Cómo va todo?', 'resumen'], ['Hola', 'saludo'], ['gracias', 'gracias'], ['¿Qué puedes hacer?', 'puede'], ['xyz', 'nada'], ['', 'nada'],
  ]) assert.equal(es(t), sale, t);
});

test('la hora sin decir mañana o tarde es la próxima que llega', () => {
  const a = (h: number, t: string) => { const e = entender(t, {...oido, ahora: masHoras(HOY, h)}); return e.tipo === 'orden' ? `${fechaLocal(e.borrador.venceEn, ZONA).slice(8)} ${horaLocal(e.borrador.venceEn, ZONA)}` : ''; };
  assert.equal(a(0, 'limpiar el patio a las 11'), '07 11:00');
  assert.equal(a(0, 'limpiar el patio a las 9'), '07 21:00');
  assert.equal(a(9, 'limpiar el patio a las 6'), '08 18:00', 'a las 19:00 ya pasaron las dos: mañana');
  assert.equal(a(0, 'limpiar el patio a las 25'), '07 12:00', 'esa hora no existe: propone dos horas');
  assert.equal(a(0, 'limpiar el patio al mediodía'), '07 12:00');
  assert.equal(a(0, 'limpiar el patio esta noche'), '07 21:00');
});

const pulso = (cambios: object = {}) => ({id: 'lavanderia', nombre: 'Lavandería', color: '#0a7', url: 'https://x.test', estado: 'ok' as const, pulso: {frase: 'Quedan 84 piezas por lavar', nivel: 'atencion', cifras: [{nombre: 'Por lavar', valor: '84'}], pendientes: [{clave: 'por-lavar', texto: 'Quedan 84 piezas por lavar', nivel: 'atencion'}], personas: [{id: 'p1', texto: 'Registra tu ciclo', faltan: 1}], hechos: [], ...cambios}});

test('oye a las otras aplicaciones y dice cuándo dejó de oírlas', async () => {
  const {gerencia} = await montar();
  assert.deepEqual(await fuentesDe(gerencia), []);
  await guardarPulsos(gerencia, Pulsos.parse({aplicaciones: [pulso(), {id: 'inventario', nombre: 'Inventario', color: '#a50', url: null, estado: 'nueva'}]}), (x) => x);
  const estados = async (min: number) => (await fuentesDe(en(gerencia, masHoras(HOY, min / 60)))).map((f) => `${f.nombre} ${f.estado}`);
  assert.deepEqual(await estados(1), ['Lavandería viva', 'Inventario nueva']);
  assert.deepEqual(await estados(10), ['Lavandería callada', 'Inventario nueva']);
  assert.equal(loMioEnOtras(await fuentesDe(gerencia), 'p1')[0].texto, 'Registra tu ciclo');
  assert.equal(loMioEnOtras(await fuentesDe(en(gerencia, masHoras(HOY, 1))), 'p1').length, 0, 'lo viejo no se muestra como de ahora');
  // Contesta algo que no se entiende: se queda con lo último que sí entendió.
  await guardarPulsos(en(gerencia, masHoras(HOY, 1)), Pulsos.parse({aplicaciones: [{...pulso(), pulso: {nada: 1}}]}));
  const [l, ...mas] = await fuentesDe(en(gerencia, masHoras(HOY, 1)));
  assert.equal(mas.length, 0, 'la que ya no está en la central se olvida');
  assert.equal(l.pulso?.frase, 'Quedan 84 piezas por lavar');
  await sinPulsos(gerencia, 'la app central no contesta');
  const otra = await montar();
  assert.deepEqual(await fuentesDe(otra.gerencia), [], 'cada empresa oye lo suyo');
});

test('el parte junta eventos, órdenes y aplicaciones, y propone a quién', async () => {
  const {gerencia, pepe, ana, a, t, db, empresaId} = await listo();
  const areaDe = async (c: string) => (await db.select().from(areas).where(eq(areas.empresaId, empresaId))).find((x) => x.clave === c)!.id;
  await marcarTurno(a(pepe, -72), true);
  await marcarTurno(a(ana, -72), true);
  await reportar(a(pepe, -71), (await t('menaje.platos')).id, 'No encuentro los platos');
  await encargar(a(gerencia, -72), {titulo: 'Barrer la bodega', areaId: await areaDe('bodega'), usuarioId: pepe.actor.id, venceEn: masHoras(a(gerencia, -72).ahora, 0.5)});
  await guardarPulsos(a(gerencia, -70), Pulsos.parse({aplicaciones: [pulso()]}), (x) => x);
  const p = await parte(a(gerencia, -70));
  const de = (tipo: string) => p.asuntos.filter((x) => x.tipo === tipo).map((x) => x.titulo);
  assert.deepEqual(de('ayuda'), ['Bodega: no encuentro los platos']);
  assert.deepEqual(de('vencida'), ['«Barrer la bodega» se atrasó 1 h 30 min']);
  assert.deepEqual(de('fuente'), ['Quedan 84 piezas por lavar']);
  assert.equal(p.asuntos.find((x) => x.tipo === 'vencida')!.propuesta?.nombre, 'Ana', 'Pepe ya tiene algo entre manos');
  assert.equal(p.animo, 'atento');
  assert.match(p.saluda, /^Buen\S+ \S+, Gabriel$/);
  assert.match(p.dice[0], /^Bodega: no encuentro los platos\.$/, 'empieza por lo más urgente');
  assert.match(cuantoEspera(p.asuntos)[0], /^\d+ cosas te necesitan/);
  assert.equal(p.cuenta.enTurno, 2);
  await encargar(a(gerencia, -70), {titulo: 'Lavar lo que queda', areaId: await areaDe('lavanderia'), venceEn: a(gerencia, -60).ahora, origen: 'lavanderia:por-lavar'});
  assert.deepEqual((await parte(a(gerencia, -69.95))).asuntos.filter((x) => x.tipo === 'fuente'), [], 'ya se encargó: no espera a nadie');
});

test('contesta con datos y devuelve un borrador en vez de hacer', async () => {
  const {gerencia, pepe, a} = await listo();
  await marcarTurno(a(pepe, -72), true);
  const di = (t: string) => conversar(a(gerencia, -72), t, {alias: hotelEventos.oido});
  const turno = await di('¿Quién está en turno?');
  assert.equal(turno.dice, '1 persona en turno.');
  assert.deepEqual(turno.lineas.map((l) => l.texto), ['Pepe']);
  assert.match((await di('¿qué falta en bodega?')).dice, /^Bodega tiene 4 cosas abiertas/);
  assert.equal((await di('¿qué hay hoy?')).dice, 'No hay nada en el cuaderno hoy.');
  assert.equal((await di('¿qué hay en el cuaderno hoy?')).dice, 'No hay nada en el cuaderno hoy.');
  assert.deepEqual((await di('eventos de la semana')).lineas.map((l) => l.texto), ['Congreso Andino']);
  assert.match((await di('¿quién debe?')).dice, /600/);
  const o = await di('Encárgale a Pepe barrer la bodega a las 8 de la noche');
  assert.equal(o.borrador?.usuarioId, pepe.actor.id);
  assert.match(o.dice, /^Se lo encargo a Pepe\. Para hoy, 20:00\. ¿Lo envío\?$/);
  assert.match((await di('patata')).dice, /todavía no lo entiendo/);
  await assert.rejects(conversar(pepe, '¿quién debe?'), /permiso/);
});

test('el dinero se ve en lo que mira Gerencia y nunca en la orden que recibe un empleado', async () => {
  const {gerencia, persona, db, empresaId} = await montar();
  const pepe = await persona('Pepe', 'empleado', 'bodega');
  const cuenta = (nivel: string) => guardarPulsos(gerencia, Pulsos.parse({aplicaciones: [{id: 'inventario', nombre: 'Inventario', color: '#a50', url: null, estado: 'ok', pulso: {
    frase: '1 cosa urgente', nivel: 'atencion', cifras: [{nombre: 'Por hacer', valor: '1'}, {nombre: 'En las bodegas', valor: '$6.480', dinero: true}, {nombre: 'Se debe', valor: '$1.215,30', dinero: true}],
    pendientes: [{clave: 'vencidos', texto: 'Hay 3 productos vencidos', nivel, monto: 46.8}, {clave: 'contar', texto: 'Falta contar 12 productos', nivel: 'atencion', monto: 'mucho'}],
  }}]}), () => 'bodega');
  await cuenta('atencion');
  const {asuntos} = await parte(gerencia);
  assert.deepEqual(asuntos.map((x) => [x.titulo, x.monto]), [['Hay 3 productos vencidos', 46.8], ['Falta contar 12 productos', null]], 'un monto que no es un número se deja fuera');
  assert.doesNotMatch(JSON.stringify(asuntos.map(({monto, ...x}) => x)), /46[.,]8|\$/);

  const di = (t: string) => conversar(gerencia, t, {alias: hotelEventos.oido});
  const deuda = await di('¿Cuánto les debemos a los proveedores?');
  assert.equal(deuda.dice, 'Se debe: $1.215,30, según Inventario.');
  assert.deepEqual(deuda.lineas.map((l) => `${l.texto}: ${l.detalle}`), ['En las bodegas: $6.480, Inventario', 'Hay 3 productos vencidos: $46,80, Inventario']);
  assert.equal((await di('¿Cuánta plata hay en la bodega?')).lineas.length, 3);
  assert.equal((await di('¿Cuánta plata hay en cocina?')).dice, 'Cocina no me cuenta de dinero.');
  await assert.rejects(conversar(pepe, '¿Cuánto debemos?'), /permiso/);

  // Lo urgente se vuelve una orden sola: a Pepe le llega qué hacer, sin cuánto vale.
  await cambiarPiloto(gerencia, true);
  await cuenta('urgente');
  await ponerDeFuentes({...gerencia, actor: {id: null, nombre: 'Torre', perfil: 'gerencia'}});
  const [orden] = await db.select().from(operaciones).where(and(eq(operaciones.empresaId, empresaId), eq(operaciones.origen, 'inventario:vencidos')));
  assert.equal(orden.titulo, 'Hay 3 productos vencidos');
  const suyas = await db.select().from(tareas).where(eq(tareas.operacionId, orden.id));
  assert.doesNotMatch(JSON.stringify([orden, suyas]), /46[.,]8|\$/);
});
