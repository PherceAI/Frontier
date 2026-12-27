import {test} from 'node:test';
import assert from 'node:assert/strict';
import {eq} from 'drizzle-orm';
import {numerosDia} from '../lib/db/schema.ts';
import {diasDemo} from '../lib/db/demo.ts';
import {sumarDias} from '../lib/fechas.ts';
import {conversar} from '../nucleo/conversar.ts';
import {evaluar, type Cruce} from '../nucleo/cruces.ts';
import {enNumero} from '../nucleo/en-numero.ts';
import {guardarPulsos} from '../nucleo/fuentes.ts';
import {guardarDias, historia, type Historia} from '../nucleo/numeros.ts';
import {registrarPago} from '../nucleo/confirmacion.ts';
import {reservar} from '../nucleo/reservas.ts';
import {ferreteria} from '../rubros/ferreteria.ts';
import {hotelEventos} from '../rubros/hotel-eventos.ts';
import {en, evento, HOY, INICIO, masHoras, montar} from './ayuda.mts';

const DIA = '2026-12-07';
/** Una serie de días seguidos que termina ayer (o donde se diga). */
const serie = (fuente: string, clave: string, valores: number[], hasta = 1) => ({
  fuente, app: fuente, clave, nombre: clave, unidad: null, mejor: null, dias: new Map(valores.map((v, i) => [sumarDias(DIA, -(valores.length - 1 - i + hasta)), v])),
});
const con = (...series: ReturnType<typeof serie>[]): Historia => ({hoy: DIA, series});
const vaiven = (n: number, base: number, mas = 2) => Array.from({length: n}, (_, i) => base + ((i * 7) % 5 - 2) * mas / 2);
const CAMBIO: Cruce = {clave: 'c', titulo: 'Prendas por ciclo', tipo: 'cambio', area: 'x', orden: 'Revisar', mira: {de: 'a.lavado', entre: 'a.ciclos', unidad: 'prendas', mejor: 'mas'}, si: {baja: 'A medio llenar.'}};
const JUNTOS: Cruce = {clave: 'j', titulo: 'Sin lavar', tipo: 'juntos', area: 'x', orden: 'Preparar', cuando: {de: 'a.lleno', corte: 'mitad', alto: 'Los días llenos', bajo: 'los demás'}, mira: {de: 'a.quedo', unidad: 'prendas', mejor: 'menos', dice: 'quedan {n} sin lavar'}, si: {sube: 'No alcanza.'}};

test('con pocos días no afirma nada: dice cuántos faltan', () => {
  assert.deepEqual([evaluar(con(), CAMBIO).estado, evaluar(con(), CAMBIO).tiene], ['pocos', 0]);
  const r = evaluar(con(serie('a', 'lavado', [100, 100, 100, 100, 100]), serie('a', 'ciclos', [5, 5, 5, 5, 5])), CAMBIO);
  assert.equal(r.estado, 'pocos');
  assert.equal(r.dice, 'Todavía junto datos: tengo 4 de los 14 días que necesito para comparar.');
  assert.equal(r.puede, null);
  // Mucha historia, pero la última semana la aplicación no contó nada: tampoco se compara.
  assert.equal(evaluar(con(serie('a', 'lavado', vaiven(30, 100), 9), serie('a', 'ciclos', vaiven(30, 5, 0), 9)), CAMBIO).estado, 'pocos');
});

test('avisa solo si la diferencia es más grande que el vaivén de siempre', () => {
  const ciclos = serie('a', 'ciclos', Array(35).fill(5));
  const igual = evaluar(con(serie('a', 'lavado', vaiven(35, 125, 20)), ciclos), CAMBIO);
  assert.equal(igual.estado, 'igual');
  assert.match(igual.dice, /como siempre/);
  const cae = evaluar(con(serie('a', 'lavado', [...vaiven(28, 125, 10), ...vaiven(7, 80, 10)]), ciclos), CAMBIO);
  assert.deepEqual([cae.estado, cae.bueno, cae.puede], ['distinto', false, 'A medio llenar.']);
  assert.match(cae.dice, /^1\d(,\d)? prendas en la última semana\. Lo de siempre es 25\.$/);
  // Un solo día raro no hace una semana distinta, aunque mueva la media más de un 20 %.
  const raro = evaluar(con(serie('a', 'lavado', [...vaiven(28, 125, 10), 125, 125, 125, 400, 125, 125, 125]), ciclos), CAMBIO);
  assert.equal(raro.estado, 'igual');
});

test('el día de hoy no cuenta, porque no ha terminado, y no se divide entre cero', () => {
  const r = evaluar(con(serie('a', 'lavado', [...Array(35).fill(100), 3], 0), serie('a', 'ciclos', [0, ...Array(35).fill(4)], 0)), CAMBIO);
  assert.deepEqual([r.puntos.at(-1)!.dia, r.puntos.length, r.estado], ['2026-12-06', 34, 'igual']);
});

test('cruza dos números: cómo va uno los días en que el otro es alto', () => {
  const lleno = Array.from({length: 28}, (_, i) => (i % 7 > 4 ? 40 : 20));
  const r = evaluar(con(serie('a', 'lleno', lleno), serie('a', 'quedo', lleno.map((x, i) => (x === 40 ? 38 : 8) + (i % 3)))), JUNTOS);
  assert.deepEqual([r.estado, r.bueno, r.puede, r.compara.map((x) => x.dias)], ['distinto', false, 'No alcanza.', [8, 20]]);
  assert.match(r.dice, /^Los días llenos, quedan 39 prendas sin lavar; los demás, \d+(,\d)?\.$/);
  const parejo = evaluar(con(serie('a', 'lleno', lleno), serie('a', 'quedo', vaiven(28, 20, 6))), JUNTOS);
  assert.equal(parejo.estado, 'igual');
  assert.match(parejo.dice, /^No se nota diferencia/);
  // Todos los días iguales: no hay días llenos con qué comparar.
  assert.equal(evaluar(con(serie('a', 'lleno', Array(28).fill(20)), serie('a', 'quedo', vaiven(28, 20))), JUNTOS).estado, 'pocos');
});

test('nunca dice que una cosa cause la otra, en ningún rubro, y todo cruce apunta a un área que existe', () => {
  for (const r of [hotelEventos, ferreteria]) for (const c of r.cruces ?? []) {
    assert.ok(r.areas.some((a) => a.clave === c.area), `${c.clave}: ${c.area}`);
    assert.ok(c.orden.length <= 120 && Object.values(c.si).length > 0, c.clave);
    assert.doesNotMatch(JSON.stringify(c), /por culpa|causa|provoca/i, c.clave);
  }
});

async function conHistoria() {
  const m = await montar();
  const torre = {...m.gerencia, actor: {id: null, nombre: 'Torre', perfil: 'gerencia' as const}};
  const pulso = {frase: 'Va bien', nivel: 'bien', cifras: [], pendientes: [], personas: [], hechos: []};
  await guardarPulsos(torre, {aplicaciones: ['lavanderia', 'limpieza'].map((id) => ({id, nombre: id === 'limpieza' ? 'Limpieza' : 'Lavandería', color: '#000', url: null, estado: 'ok' as const, pulso}))}, (a) => a);
  return {...m, torre};
}

test('guarda lo que cuentan, corrige los días pasados y deja fuera lo que no entiende', async () => {
  const {gerencia, torre, db, empresaId} = await conHistoria();
  const numeros = {bajo: {nombre: 'Ropa que bajó', unidad: 'prendas'}};
  await guardarDias(torre, {aplicaciones: {lavanderia: {numeros, dias: {'2026-12-05': {bajo: 90}, '2026-12-06': {bajo: 100}}}, limpieza: {dias: 'mal'}, desconocida: {numeros, dias: {'2026-12-06': {bajo: 1}}}}});
  await guardarDias(torre, {aplicaciones: {lavanderia: {numeros, dias: {'2026-12-06': {bajo: 120}}}}});
  assert.equal((await db.select().from(numerosDia).where(eq(numerosDia.empresaId, empresaId))).length, 2);
  const h = await historia(gerencia);
  assert.deepEqual(h.series.map((s) => [s.app, s.nombre, [...s.dias]]), [['Lavandería', 'Ropa que bajó', [['2026-12-05', 90], ['2026-12-06', 120]]]]);
  assert.equal((await historia((await montar()).gerencia)).series.length, 0, 'cada empresa ve solo lo suyo');
});

test('suma sus propios números: un día sin eventos es un cero desde que lleva la agenda', async () => {
  const {gerencia, salones} = await montar();
  const {id} = await reservar(gerencia, evento([salones[0].id]));
  await registrarPago(gerencia, id, 60_000, null);
  const h = await historia(en(gerencia, masHoras(INICIO, 48)));
  const eventos = h.series.find((s) => s.clave === 'eventos')!;
  assert.deepEqual([eventos.dias.get('2026-12-18'), eventos.dias.get('2026-12-17')], [1, 0]);
  const [vencian, aTiempo] = ['tareas', 'atiempo'].map((c) => h.series.find((s) => s.clave === c)!);
  assert.ok([...vencian.dias.values()].reduce((a, b) => a + b) > 5 && [...aTiempo.dias.values()].every((x) => x === 0), 'nadie las hizo');
});

test('contesta con números: los de un área, los de ayer y lo que nota al juntarlos', async () => {
  const {gerencia, torre} = await conHistoria();
  const di = (t: string) => conversar(gerencia, t, {alias: hotelEventos.oido, cruces: hotelEventos.cruces});
  assert.match((await di('¿Qué notas en los números?')).dice, /juntando días/);
  await guardarDias(torre, {aplicaciones: diasDemo('2026-12-07')});
  const nota = await di('¿Qué notas en los números?');
  assert.match(nota.dice, /veo \d cosas que vale la pena mirar/);
  assert.ok(nota.lineas.some((l) => l.texto === 'Prendas por ciclo de lavado' && /en la última semana/.test(l.detalle!)), JSON.stringify(nota.lineas));
  const ropa = await di('¿Cómo va la ropa esta semana?');
  assert.match(ropa.dice, /^Lavandería, en los últimos 7 días\. Me fijo en esto\. Prendas por ciclo de lavado: \d/);
  assert.match(ropa.lineas.find((l) => l.texto === 'Ropa que bajó')!.detalle!, /^\d+ prendas al día\. Lo de siempre, \d+$/);
  const ayer = await di('¿Cuánta ropa bajó ayer?');
  assert.match(ayer.dice, /^Ayer en Lavandería/);
  assert.doesNotMatch(ayer.lineas[0].detalle!, /al día/);
  assert.match((await di('¿Cómo va la ropa?')).dice, /Va bien/, 'sin decir cuándo, es lo de ahora');
  assert.match((await di('¿Qué eventos hay esta semana?')).dice, /calendario/, 'los eventos no son números');
});

test('el dinero se escribe con sus centavos, y desde cien sin ellos', () => {
  assert.deepEqual([3.265, 0.4, 0, 99.999, 1234.56, -12.5].map((x) => enNumero(x, '$')), ['$3,27', '$0,40', '$0', '$100', '$1.235', '-$12,50']);
  const r = evaluar(con(serie('a', 'gasto', [...vaiven(28, 60, 4), ...vaiven(7, 90, 4)]), serie('a', 'cuartos', Array(35).fill(20))), {...CAMBIO, mira: {de: 'a.gasto', entre: 'a.cuartos', unidad: '$', mejor: 'menos'}, si: {sube: 'Se saca más.'}});
  assert.deepEqual([r.dinero, r.estado, r.bueno, r.dice], [true, 'distinto', false, '$4,47 en la última semana. Lo de siempre es $3.']);
  assert.equal(evaluar(con(), CAMBIO).dinero, false);
});

test('los cruces de la bodega: gasto por habitación, eventos y pérdidas, y solo para Gerencia y Dirección', async () => {
  const {gerencia, torre, dueno} = await conHistoria();
  await guardarPulsos(torre, {aplicaciones: ['lavanderia', 'inventario'].map((id) => ({id, nombre: id === 'inventario' ? 'Inventario' : 'Lavandería', color: '#000', url: null, estado: 'ok' as const, pulso: {frase: 'Va bien', nivel: 'bien'}}))}, (a) => a);
  await guardarDias(torre, {aplicaciones: diasDemo('2026-12-07')});
  const h = await historia(gerencia);
  const de = (clave: string) => evaluar(h, hotelEventos.cruces!.find((c) => c.clave === clave)!);
  const gasto = de('gasto-por-habitacion');
  assert.deepEqual([gasto.estado, gasto.bueno, gasto.dinero], ['distinto', false, true]);
  assert.match(gasto.dice, /^\$4,\d\d en la última semana\. Lo de siempre es \$3,\d\d\.$/);
  assert.doesNotMatch(gasto.puede!, /\$|\d/, 'lo que sí va en la orden no lleva montos');
  assert.equal(de('perdidas').dinero, true);
  assert.equal(de('sin-anotar').dinero, false);
  // Con la agenda llena de eventos los sábados, se ve cuánto más usa el restaurante esos días.
  const eventos = {fuente: 'torre', app: 'Torre', clave: 'eventos', nombre: 'Eventos del día', unidad: null, mejor: null, dias: new Map(Array.from({length: 40}, (_, i) => sumarDias(DIA, -i)).map((d) => [d, [5, 6].includes(new Date(d).getUTCDay()) ? 1 : 0]))};
  const evento = evaluar({...h, series: [...h.series.filter((s) => s.clave !== 'eventos'), eventos]}, hotelEventos.cruces!.find((c) => c.clave === 'evento-cocina')!);
  assert.match(evento.dice, /^Los días con evento, se usan \$1\d\d de la bodega; los días sin evento, \$9\d(,\d\d)?\.$/);
  assert.ok(await historia(dueno));
  await assert.rejects(historia({...gerencia, actor: {id: null, nombre: 'Pepe', perfil: 'empleado'}}), /permiso/);
});
