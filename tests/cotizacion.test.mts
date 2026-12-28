import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {and, eq} from 'drizzle-orm';
import {avisos, operaciones, pagos, tareas, usuarios} from '../lib/db/schema.ts';
import {cambiosEnPalabras, quienSeEntera} from '../lib/cambios.ts';
import {operacionDelEnlace, rutaDeCliente} from '../lib/auth/enlace-cliente.ts';
import {alCambiar, cuantoDe, horasDe, nombreDe, pasosDe, totalDe, VACIO, valorDe} from '../lib/cotizar.ts';
import {estadoDe, sigueDe} from '../lib/evento.ts';
import {textoDeOrden} from '../lib/orden.ts';
import {celular, enlaceWhatsApp} from '../lib/whatsapp.ts';
import {verificarBitacora} from '../nucleo/bitacora.ts';
import {cartaDe, guardarEnCarta, quitarDeCarta} from '../nucleo/carta.ts';
import {anularPago, registrarPago} from '../nucleo/confirmacion.ts';
import {expediente, franjas} from '../nucleo/consultas.ts';
import {aceptar, cambiarResponsable, vistaCliente} from '../nucleo/cotizacion.ts';
import type {Ctx} from '../nucleo/ctx.ts';
import {buscarEnCuaderno, loQueSeDebe, loQueViene} from '../nucleo/cuaderno.ts';
import {ordenDe} from '../nucleo/orden.ts';
import {cancelar, reservar, type NuevaOperacion} from '../nucleo/reservas.ts';
import {prever, publicarVersion} from '../nucleo/versiones.ts';
import {cotizaDe} from '../rubros/index.ts';
import {en, evento, FIN, INICIO, masHoras, montar} from './ayuda.mts';

const MENU = {descripcion: 'Almuerzo ejecutivo', cantidad: 40, categoria: 'alimentacion', precioCentavos: 1_250, porPersona: true, incluye: ['Entrada: locro', 'Fuerte: pollo al horno'], hora: '13:30'};
const NINOS = {descripcion: 'Menú de niños', cantidad: 5, categoria: 'alimentacion', precioCentavos: 800};
const MICRO = {descripcion: 'Micrófono', cantidad: 1, categoria: 'audio', precioCentavos: 2_000};
const ITEMS = [MENU, NINOS, MICRO];
const cotizada = (recursoIds: string[], cambios: Partial<NuevaOperacion> = {}) => evento(recursoIds, {
  titulo: 'Boda Paredes', cliente: 'Familia Paredes', contacto: '0991234567', cantidad: 45, ninos: 5, items: ITEMS, totalCentavos: 56_000, montaje: 'Mesas redondas',
  detalles: [{nombre: 'Color de listones', valor: 'Amarillo'}], notas: 'Mesa aparte para el pastel', ...cambios,
});
/** Quien abre el enlace no tiene cuenta. */
const cliente = (c: Ctx): Ctx => ({...c, actor: {id: null, nombre: 'Familia Paredes', perfil: 'empleado'}});

async function lista() {
  const m = await montar();
  const rosa = await m.persona('Rosa', 'empleado', 'cocina');
  const luis = await m.persona('Luis', 'empleado', 'audio');
  const ana = await m.persona('Ana', 'empleado', 'montaje');
  const {id, numero} = await reservar(m.gerencia, cotizada([m.salones[0].id]));
  const op = async () => (await m.db.select().from(operaciones).where(eq(operaciones.id, id)))[0];
  const recibio = async (quien: string) => (await m.db.select({titulo: avisos.titulo, texto: avisos.texto}).from(avisos).innerJoin(usuarios, eq(usuarios.id, avisos.usuarioId))
    .where(and(eq(avisos.operacionId, id), eq(usuarios.nombre, quien)))).map((a) => `${a.titulo}. ${a.texto}`);
  return {...m, rosa, luis, ana, id, numero, op, recibio};
}

test('el total sale de las líneas y no se puede escribir otro', async () => {
  assert.equal(totalDe(ITEMS), 56_000);
  assert.equal(totalDe(ITEMS, -6_000), 50_000);
  const {gerencia, salones} = await montar();
  const s = [salones[0].id];
  await assert.rejects(reservar(gerencia, cotizada(s, {totalCentavos: 50_000})), /no cuadra/);
  await assert.rejects(reservar(gerencia, cotizada(s, {ajusteCentavos: -60_000, totalCentavos: 0})), /descuento/);
  await assert.rejects(reservar(gerencia, cotizada(s, {items: [{...MENU, precioCentavos: 12.5}]})), /precio de «Almuerzo/);
  await assert.rejects(reservar(gerencia, cotizada(s, {ninos: 60})), /niños/);
  const {id} = await reservar(gerencia, cotizada(s, {ajusteCentavos: -6_000, totalCentavos: 50_000}));
  const x = await expediente(gerencia, id);
  assert.deepEqual([x.op.totalCentavos, x.datos.ajusteCentavos, x.datos.ninos, x.responde.nombre], [50_000, -6_000, 5, 'Gabriel']);
});

test('el cliente acepta una versión exacta, y si cambia hay que preguntarle otra vez', async () => {
  const {id, gerencia, dueno, op, recibio, salones} = await lista();
  const c = cliente(gerencia);
  const v = await vistaCliente(c, id);
  assert.deepEqual([v.totalCentavos, v.anticipoCentavos, v.pagadoCentavos, v.puedeAceptar, v.aceptadaEn], [56_000, 28_000, 0, true, null]);
  await aceptar(c, id, 1);
  await aceptar(c, id, 1);
  assert.equal((await op()).estado, 'tentativa', 'aceptar no confirma: falta el anticipo');
  assert.deepEqual(await recibio('Gabriel'), ['Familia Paredes aceptó la cotización. «Boda Paredes». Falta el anticipo para confirmarla.'], 'un solo aviso aunque toque dos veces');

  await publicarVersion(gerencia, id, cotizada([salones[0].id], {detalles: [{nombre: 'Color de listones', valor: 'Azul'}]}), null);
  const otra = await vistaCliente(c, id);
  assert.deepEqual([otra.version, otra.aceptadaEn, otra.cambio, otra.puedeAceptar], [2, null, true, true]);
  await assert.rejects(aceptar(c, id, 1), /cambió/);
  await aceptar(c, id, 2);
  assert.equal((await op()).aceptadaVersion, 2);

  const tarde = en(c, masHoras(INICIO, 1));
  await assert.rejects(aceptar(tarde, id, 3), /ya no se puede/);
  assert.equal((await verificarBitacora(dueno)).ok, true);
});

test('una cotización vencida se ve, pero ya no se acepta', async () => {
  const {id, gerencia} = await lista();
  const tarde = en(cliente(gerencia), masHoras(gerencia.ahora, 49));
  assert.deepEqual([(await vistaCliente(tarde, id)).vencida, (await vistaCliente(tarde, id)).puedeAceptar], [true, false]);
  await assert.rejects(aceptar(tarde, id, 1), /ya no se puede/);
});

test('un pago se guarda una vez aunque se mande dos, con su medio y su comprobante', async () => {
  const {id, gerencia, db} = await lista();
  const pago = {id: randomUUID(), medio: 'transferencia' as const, comprobante: {archivo: 'x.jpg', tipo: 'image/jpeg'}};
  assert.deepEqual(await registrarPago(gerencia, id, 10_000, null, pago), {estado: 'tentativa', faltaCentavos: 18_000});
  assert.deepEqual(await registrarPago(gerencia, id, 10_000, null, pago), {estado: 'tentativa', faltaCentavos: 18_000, repetido: true});
  await assert.rejects(registrarPago(gerencia, id, 11_000, null, pago), /otros datos/);
  assert.equal((await db.select().from(pagos).where(eq(pagos.operacionId, id))).length, 1);
  assert.equal((await registrarPago(gerencia, id, 18_000, null, {medio: 'efectivo'})).estado, 'confirmada');
});

test('un pago anulado deja de sumar en todas partes', async () => {
  const {id, gerencia, rosa} = await lista();
  const mal = randomUUID();
  await registrarPago(gerencia, id, 5_000, null, {id: mal});
  await assert.rejects(anularPago(rosa, mal), /permiso/);
  await anularPago(gerencia, mal);
  await assert.rejects(anularPago(gerencia, mal), /ya estaba/);
  const x = await expediente(gerencia, id);
  assert.deepEqual([x.pagadoCentavos, x.pagos.length, Boolean(x.pagos[0].anuladoEn)], [0, 1, true]);
  assert.equal((await franjas(gerencia)).find((f) => f.id === id)!.pagadoCentavos, 0);
  assert.equal((await vistaCliente(gerencia, id)).pagadoCentavos, 0);
  assert.deepEqual(await registrarPago(gerencia, id, 5_000, null), {estado: 'tentativa', faltaCentavos: 23_000});
});

test('la orden de pedido sale de lo cotizado y nunca lleva precios', async () => {
  const {id, gerencia, rosa, luis, persona} = await lista();
  assert.equal((await ordenDe(rosa, id)).cantidad, 45, 'todo el equipo puede leer qué hay apuntado');
  await registrarPago(gerencia, id, 28_000, null);
  const marta = await persona('Marta', 'empleado', 'lavanderia');
  assert.deepEqual(await ordenDe(marta, id), await ordenDe(luis, id), 'también quien no tiene tareas en el evento');
  const o = await ordenDe(rosa, id);
  assert.equal(JSON.stringify(o).match(/centavos|1250|56000|991234567/i), null, 'ni precios ni el teléfono del cliente');
  assert.deepEqual([o.cantidad, o.ninos, o.recursos, o.responde], [45, 5, ['Salón Cóndor'], 'Gabriel']);

  const texto = textoDeOrden(o, {zona: 'America/Guayaquil', menu: cotizaDe('hotel-eventos').menu.categoria});
  assert.doesNotMatch(texto, /\$|12,50|560/);
  for (const dice of ['ORDEN DE PEDIDO', 'viernes 18 de diciembre', 'Salón Cóndor', '45 (40 adultos y 5 niños)', '40 × Almuerzo ejecutivo', 'Se sirve: 13:30', 'Entrada: locro', 'Color de listones: *AMARILLO*', 'Mesa aparte para el pastel', 'Responde: Gabriel']) {
    assert.ok(texto.includes(dice), `falta «${dice}» en:\n${texto}`);
  }
});

test('el color llega a quien monta, y si cambia se le avisa solo a esa persona', async () => {
  const {id, gerencia, rosa, luis, ana, db, recibio, salones} = await lista();
  await registrarPago(gerencia, id, 28_000, null);
  const t = async (clave: string) => (await db.select().from(tareas).where(and(eq(tareas.operacionId, id), eq(tareas.clave, clave))))[0];
  assert.equal((await t('salon.montaje')).detalle, 'Mesas redondas para 45 personas. Color de listones: Amarillo.');
  assert.match((await t('cocina.insumos')).detalle!, /40 × Almuerzo ejecutivo \(a las 13:30\)/);

  const azul = cotizada([salones[0].id], {detalles: [{nombre: 'Color de listones', valor: 'Azul'}]});
  const dice = async (horas: number) => quienSeEntera((await prever(en(gerencia, masHoras(INICIO, horas)), id, azul)).areas);
  assert.equal(await dice(-200), 'Salones todavía no empieza: cuando le toque, ya verá lo nuevo.', 'con semanas por delante nadie ha empezado, pero no se puede decir que nadie se entera');
  assert.equal(await dice(-2), 'Al guardar le aviso a Salones.');

  const h = masHoras(INICIO, -2);
  const r = await publicarVersion(en(gerencia, h), id, azul, null);
  assert.deepEqual(r.areas.filter((a) => a.revisan.length).map((a) => a.nombre), ['Salones']);
  assert.match((await recibio(ana.actor.nombre)).at(-1)!, /Color de listones: Amarillo → Azul/);
  assert.deepEqual([await recibio(rosa.actor.nombre), await recibio(luis.actor.nombre)], [[], []]);
});

test('si cambia la comida, a Audio no se le pregunta nada; si solo cambia el precio, a nadie', async () => {
  const {id, gerencia, luis, rosa, recibio, salones} = await lista();
  await registrarPago(gerencia, id, 28_000, null);
  const g = en(gerencia, masHoras(INICIO, -20));
  const s = [salones[0].id];
  const r = await publicarVersion(g, id, cotizada(s, {items: [{...MENU, hora: '14:00'}, NINOS, MICRO]}), null);
  assert.ok(!r.areas.find((a) => a.clave === 'audio')!.revisan.length);
  assert.match((await recibio(rosa.actor.nombre)).at(-1)!, /Almuerzo ejecutivo, hora: 13:30 → 14:00/);
  assert.deepEqual(await recibio(luis.actor.nombre), []);
  const antes = (await recibio(rosa.actor.nombre)).length;
  const caro = await publicarVersion(g, id, cotizada(s, {items: [{...MENU, hora: '14:00', precioCentavos: 1_500}, NINOS, MICRO], totalCentavos: 66_000}), null);
  assert.deepEqual(caro.areas.filter((a) => a.revisan.length), []);
  assert.equal((await recibio(rosa.actor.nombre)).length, antes);
});

test('la lista de precios: se agrega, se cambia, se quita y vuelve; lo cotizado conserva su precio', async () => {
  const {id, gerencia, rosa} = await lista();
  await assert.rejects(async () => cartaDe(rosa), /permiso/);
  const nuevo = {nombre: ' Almuerzo  ejecutivo ', categoria: 'alimentacion', precioCentavos: 1_250, porPersona: true, incluye: ['Entrada', ' ', 'Fuerte']};
  const uno = await guardarEnCarta(gerencia, nuevo);
  assert.deepEqual((await cartaDe(gerencia)).map((c) => [c.nombre, c.incluye]), [['Almuerzo ejecutivo', ['Entrada', 'Fuerte']]]);
  await assert.rejects(guardarEnCarta(gerencia, {...nuevo, nombre: 'almuerzo ejecutivo'}), /Ya existe/);
  await assert.rejects(guardarEnCarta(gerencia, {...nuevo, nombre: 'Otro', precioCentavos: NaN}), /precio/);
  await guardarEnCarta(gerencia, {...nuevo, id: uno, precioCentavos: 1_400});
  assert.equal((await expediente(gerencia, id)).datos.items[0].precioCentavos, 1_250);
  await quitarDeCarta(gerencia, uno);
  assert.equal((await cartaDe(gerencia)).length, 0);
  assert.equal(await guardarEnCarta(gerencia, nuevo), uno, 'el que vuelve es el mismo');
});

test('siempre hay alguien que responde, y se le avisa', async () => {
  const {id, gerencia, rosa, recibio} = await lista();
  assert.equal(await cambiarResponsable(gerencia, id, rosa.actor.id!), 'Rosa');
  assert.match((await recibio('Rosa'))[0], /Respondes por «Boda Paredes»/);
  assert.equal((await expediente(gerencia, id)).responde.nombre, 'Rosa');
  await assert.rejects(cambiarResponsable(rosa, id, rosa.actor.id!), /permiso/);
});

test('el cuaderno: lo que viene, lo que se debe y encontrar una cotización vieja', async () => {
  const {id, numero, gerencia, rosa, dueno} = await lista();
  await registrarPago(gerencia, id, 30_000, null);
  const [r] = await loQueViene(gerencia);
  assert.deepEqual([r.titulo, r.totalCentavos, r.pagadoCentavos, r.recursos, r.vencida], ['Boda Paredes', 56_000, 30_000, ['Salón Cóndor'], false]);
  assert.equal(estadoDe(r, gerencia.ahora).texto, 'Debe $260');
  await assert.rejects(loQueViene(rosa), /permiso/, 'lleva dinero: un empleado no lo lee');

  const pasado = en(gerencia, masHoras(INICIO, 30));
  assert.deepEqual([(await loQueViene(pasado)).length, (await loQueSeDebe(pasado)).map((x) => x.id), (await loQueSeDebe(gerencia)).length], [0, [id], 0]);
  await registrarPago(pasado, id, 26_000, null);
  assert.equal((await loQueSeDebe(pasado)).length, 0);

  for (const q of ['paredes', 'PARÉDES', '0991234', '099 123 4567', String(numero), `000${numero}`]) assert.deepEqual((await buscarEnCuaderno(dueno, q)).map((x) => x.id), [id], q);
  for (const q of ['', '  ', 'zzz', '%', '0000000']) assert.equal((await buscarEnCuaderno(dueno, q)).length, 0, `«${q}»`);
  await cancelar(gerencia, id, 'Se arrepintieron');
  assert.equal((await buscarEnCuaderno(dueno, 'paredes'))[0].estado, 'cancelada', 'cancelada también se encuentra');
});

test('siempre dice una sola cosa por hacer', () => {
  const e = {estado: 'tentativa' as const, vencida: false, aceptada: false, fin: FIN, totalCentavos: 56_000, pagadoCentavos: 0, anticipoCentavos: 28_000, cambioDespues: false, empezo: false};
  const paso = (x: Partial<Parameters<typeof sigueDe>[0]>) => sigueDe({...e, ...x}, 'mañana, 10:00');
  assert.equal(paso({totalCentavos: 0}).paso, 'precio');
  assert.equal(paso({}).paso, 'enviar');
  assert.deepEqual([paso({aceptada: true}).paso, paso({aceptada: true, pagadoCentavos: 8_000}).dice], ['pago', 'Aceptó. Falta el anticipo: $200.']);
  assert.equal(paso({vencida: true}).paso, 'pago');
  assert.equal(paso({estado: 'confirmada', pagadoCentavos: 28_000}).paso, 'pago');
  assert.equal(paso({estado: 'confirmada', pagadoCentavos: 56_000, cambioDespues: true}).paso, 'enviar');
  assert.equal(paso({estado: 'confirmada', pagadoCentavos: 56_000}).paso, 'orden');
  assert.equal(paso({estado: 'cancelada'}).paso, null);
});

test('si vienen más, los platos suben solos; lo que se ajustó a mano se respeta', () => {
  const b = {...VACIO('principal'), titulo: 'Boda', adultos: 40, ninos: 5, items: [{...MENU}, {...NINOS, porPersona: true}, {...MICRO, cantidad: 2}]};
  const cantidades = (x: typeof b) => x.items.map((i) => i.cantidad);
  assert.deepEqual(cantidades(alCambiar(b, {adultos: 50, ninos: 8}) as typeof b), [50, 8, 2]);
  assert.deepEqual(cantidades(alCambiar({...b, items: [{...MENU, cantidad: 43}, ...b.items.slice(1)]}, {adultos: 50}) as typeof b), [43, 5, 2]);
  assert.equal(nombreDe('Boda', 'Familia Paredes'), 'Boda Familia Paredes');
  assert.equal(nombreDe('Boda de los Paredes', 'los paredes'), 'Boda de los Paredes');
  assert.ok(!pasosDe({sinRecurso: true, conMenu: true}).includes('lugar'), 'un grupo no elige salón');
  assert.equal(horasDe('19:00', '02:00'), 7);
});

test('el celular se entiende como lo escriba cada uno', () => {
  for (const s of ['0991234567', '099 123 4567', '+593 99 123 4567', '593991234567', 'Ana, 099-123-4567']) assert.equal(celular(s), '593991234567', s);
  for (const s of [null, '', 'ana@correo.com', '032 940 000', '12345']) assert.equal(celular(s), null, String(s));
  assert.equal(celular('+57 310 123 4567'), '573101234567');
  assert.ok(enlaceWhatsApp('Hola & adiós', null).startsWith('https://wa.me/?text=Hola%20%26%20adi'));
});

test('el enlace del cliente no se puede cambiar para ver otra cotización', async () => {
  const [a, b] = [randomUUID(), randomUUID()];
  const [ta, tb] = [a, b].map((x) => rutaDeCliente(x).slice(3));
  assert.equal(operacionDelEnlace(ta), a);
  assert.equal(operacionDelEnlace(tb.slice(0, 22) + ta.slice(22)), null);
  for (const malo of ['', a, ta.slice(1), `${ta}x`, ta.replace(/.$/, (c) => (c === 'A' ? 'B' : 'A'))]) assert.equal(operacionDelEnlace(malo), null);
});

test('una estadía se cobra por noche, y si se quedan más sube sola', () => {
  const repite = {hospedaje: 'noches', alimentacion: 'días'};
  const cuarto = {descripcion: 'Habitación doble', categoria: 'hospedaje', cantidad: 15, precioCentavos: 4_500};
  let b = {...VACIO('grupo'), titulo: 'Grupo', adultos: 30, fecha: '2027-01-19', fechaFin: '2027-01-21'};
  b = alCambiar(b, {items: [cuarto, {...MENU, porPersona: true}, MICRO]}, repite) as typeof b;
  assert.deepEqual(b.items.map((i) => i.veces?.n), [2, 2, undefined], 'el micrófono se cobra una vez');
  assert.deepEqual([valorDe(b.items[0]), cuantoDe(b.items[0])], [135_000, '15 × Habitación doble, 2 noches']);

  b = alCambiar(b, {items: b.items.map((i, n) => (n === 1 ? {...i, veces: {n: 1, de: 'días'}} : i))}, repite) as typeof b;
  assert.deepEqual(b.items.map((i) => i.veces?.n), [2, undefined, undefined], 'un solo almuerzo, aunque duerman dos noches');
  b = alCambiar(b, {fechaFin: '2027-01-22'}, repite) as typeof b;
  assert.deepEqual(b.items.map((i) => i.veces?.n), [3, undefined, undefined], 'una noche más; el almuerzo sigue siendo uno');
  b = alCambiar(b, {fechaFin: '2027-01-20'}, repite) as typeof b;
  assert.deepEqual([b.items[0].veces, valorDe(b.items[0])], [undefined, 67_500]);

  assert.deepEqual(cambiosEnPalabras([{campo: 'items', antes: [cuarto], despues: [{...cuarto, veces: {n: 2, de: 'noches'}}]}], {} as never, 'America/Guayaquil'), ['Habitación doble, noches: 1 → 2']);
  assert.equal(alCambiar({...VACIO('principal'), fecha: '2027-01-19', adultos: 10}, {items: [MENU]}, repite).items[0].veces, undefined, 'un evento de un día no se repite');
});
