import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {and, eq, isNull} from 'drizzle-orm';
import {abrirPglite} from '../lib/db/index.ts';
import {conSusAreas, instalarEmpresa, leerRecursos} from '../lib/db/empresa.ts';
import {areas, avisos, empresas, recursos, tareas, turnos, usuarioAreas, usuarios} from '../lib/db/schema.ts';
import {ESPERA_MS, firmarEspera, firmarToken, leerEspera, leerToken} from '../lib/auth/sesion.ts';
import {repartir, suscribir, type Carga} from '../nucleo/avisos.ts';
import {catalogo} from '../nucleo/consultas.ts';
import {confirmarClave, ctxCentral, deLaPuerta, guardarDeCentral, personalParaCentral} from '../nucleo/central.ts';
import {cambiarAreas, entrarConClave, entrarConPin, marcarTurno, nuevoPin, usuarioDeSesion} from '../nucleo/personal.ts';
import {guardarRecurso, quitarRecurso} from '../nucleo/recursos.ts';
import {reservar} from '../nucleo/reservas.ts';
import {tomar} from '../nucleo/tareas.ts';
import {hotelEventos} from '../rubros/hotel-eventos.ts';
import {areasDePuesto} from '../rubros/index.ts';
import {evento, HOY, listo, masHoras, montar} from './ayuda.mts';

const persona = (cambios = {}) => ({persona: 'c1', nombre: 'Rosa Guamán', correo: null, rol: 'empleado', activo: true, ...cambios});
const suyas = async (db: any, id: string) => (await db.select({clave: areas.clave}).from(usuarioAreas).innerJoin(areas, eq(areas.id, usuarioAreas.areaId)).where(eq(usuarioAreas.usuarioId, id))).map((a: any) => a.clave).sort();

test('la empresa real se instala una sola vez, sin espacios ni personas de mentira', async () => {
  const db = await abrirPglite();
  assert.equal(await instalarEmpresa(db, {}), null);
  await assert.rejects(instalarEmpresa(db, {EMPRESA_NOMBRE: 'Algo', EMPRESA_RUBRO: 'no-existe'}), /no existe/);
  const id = await instalarEmpresa(db, {EMPRESA_NOMBRE: 'Hostería El Molino'});
  assert.equal(await instalarEmpresa(db, {EMPRESA_NOMBRE: 'Otra'}), null);
  const [e, ...mas] = await db.select().from(empresas);
  assert.deepEqual([e.id, e.nombre, e.codigo, mas.length], [id, 'Hostería El Molino', 'hosteriaelmolino', 0]);
  const c = await catalogo({db, empresaId: e.id, actor: {id: null, nombre: 'x', perfil: 'gerencia'}, ahora: HOY});
  assert.deepEqual([c.recursos.length, c.areas.length, (await db.select().from(usuarios)).length], [0, 11, 0]);
});

test('la empresa empieza con sus espacios y sus áreas; las tareas de las que no tiene pasan a otra', async () => {
  const db = await abrirPglite();
  const EMPRESA_AREAS = 'recepcion, habitaciones, limpieza, cocina, restaurante, bodega, lavanderia, mantenimiento, montaje>restaurante, audio>mantenimiento, cobranza>recepcion';
  const id = await instalarEmpresa(db, {EMPRESA_NOMBRE: 'Hostería', EMPRESA_AREAS, EMPRESA_RECURSOS: 'Salón Uno: 30; Piso 2 (Patio):140 ; Rincón'});
  const c = await catalogo({db, empresaId: id!, actor: {id: null, nombre: 'x', perfil: 'gerencia'}, ahora: HOY});
  assert.deepEqual(c.recursos.map((r) => [r.nombre, r.capacidad]), [['Salón Uno', 30], ['Piso 2 (Patio)', 140], ['Rincón', null]]);
  assert.equal(c.areas.length, 8);
  const area = (clave: string) => c.reglas.flatMap((r) => r.tareas).find((t) => t.clave === clave)?.area;
  assert.deepEqual([area('montaje'), area('prueba'), area('cobro'), area('vasos')], ['restaurante', 'mantenimiento', 'recepcion', 'bodega']);
  for (const [malo, dice] of [['recepcion', /falta decir/], ['recepcion, nada', /«nada» no existe/], ['recepcion, audio>cocina', /no se entiende/], ['recepcion, audio, audio>recepcion', /no se entiende/]] as const) assert.throws(() => conSusAreas(hotelEventos, malo), dice);
  for (const malo of ['Salón: mucho', 'Salón: 0']) assert.throws(() => leerRecursos(malo, 'salón'), /no se entiende/);
});

test('darle acceso a alguien lo crea una sola vez, con las áreas de su puesto', async () => {
  const {db, gerencia} = await montar();
  const {id} = await guardarDeCentral(gerencia, persona(), ['habitaciones']);
  assert.equal((await guardarDeCentral(gerencia, persona(), ['habitaciones'])).id, id);
  assert.equal((await guardarDeCentral(gerencia, persona({id}), ['bodega'])).id, id);
  assert.deepEqual(await suyas(db, id), ['habitaciones']);
  const [u] = await db.select().from(usuarios).where(eq(usuarios.id, id));
  assert.deepEqual([u.nombre, u.perfil, u.usuario, u.central, u.pinHash], ['Rosa Guamán', 'empleado', 'rosaguaman', 'c1', null]);
  // Otra persona con el mismo nombre es otra persona.
  const otra = await guardarDeCentral(gerencia, persona({persona: 'c2'}));
  assert.notEqual(otra.id, id);
  assert.deepEqual((await personalParaCentral(gerencia)).filter((p) => p.nombre === 'Rosa Guamán').map((p) => [p.rol, p.activo]), [['empleado', true], ['empleado', true]]);
});

test('lo que no puede ser se rechaza y no deja nada a medias', async () => {
  const {db, gerencia} = await montar();
  const cuantos = async () => (await db.select().from(usuarios).where(eq(usuarios.empresaId, gerencia.empresaId))).length;
  const antes = await cuantos();
  await assert.rejects(guardarDeCentral(gerencia, persona({rol: 'jefe'})), /rol/);
  await assert.rejects(guardarDeCentral(gerencia, persona({nombre: ' '})), /nombre/);
  await guardarDeCentral(gerencia, persona({persona: 'nunca', activo: false}));
  assert.equal(await cuantos(), antes);
  const a = await guardarDeCentral(gerencia, persona({correo: `a${gerencia.empresaId}@prueba.ec`}));
  await assert.rejects(guardarDeCentral(gerencia, persona({persona: 'c9', nombre: 'Otro', correo: `A${gerencia.empresaId}@prueba.ec`})), /ya lo usa Rosa/);
  await assert.rejects(guardarDeCentral(gerencia, persona({id: a.id, persona: 'c9'})), /ya está unida/);
});

test('quitarle el acceso cierra su sesión y su turno, y lo que tenía queda para el relevo', async () => {
  const {t, a, gerencia, db} = await listo(await abrirPglite());
  const {id} = await guardarDeCentral(gerencia, persona(), ['bodega']);
  const ella = {...gerencia, actor: {id, nombre: 'Rosa Guamán', perfil: 'empleado' as const}};
  const vasos = await t('menaje.vasos');
  const ahora = a(ella, -30);
  await marcarTurno(ahora, true);
  await tomar(ahora, [vasos.id]);
  const sesion = async () => leerToken(firmarToken((await db.select().from(usuarios).where(eq(usuarios.id, id)))[0], HOY))!;
  const token = await sesion();
  assert.equal((await usuarioDeSesion(db, token, HOY))?.id, id);

  await guardarDeCentral(a(gerencia, -29), persona({id, activo: false}));
  assert.equal(await usuarioDeSesion(db, token, HOY), null);
  assert.equal(await deLaPuerta(db, id), null);
  assert.equal((await db.select().from(turnos).where(and(eq(turnos.usuarioId, id), isNull(turnos.fin)))).length, 0);
  const [despues] = await db.select().from(tareas).where(eq(tareas.id, vasos.id));
  assert.deepEqual([despues.tomadaPor, despues.estado], [null, 'pendiente']);

  await guardarDeCentral(a(gerencia, -28), persona({id}));
  assert.equal((await deLaPuerta(db, id))?.id, id);
  assert.equal(await usuarioDeSesion(db, token, HOY), null);
  assert.deepEqual(await suyas(db, id), ['bodega']);
});

test('quien manda crea su clave la primera vez y después la escribe; al volver al equipo, deja de existir', async () => {
  const {db, gerencia} = await montar();
  const {id} = await guardarDeCentral(gerencia, persona({rol: 'gerencia', correo: `g${gerencia.empresaId}@prueba.ec`}), ['bodega']);
  assert.deepEqual(await suyas(db, id), []);
  await assert.rejects(confirmarClave(db, id, 'corta', HOY), /al menos 6/);
  await assert.rejects(confirmarClave(db, id, '111111', HOY), /fácil/);
  assert.equal((await confirmarClave(db, id, 'molino27', HOY)).id, id);
  assert.equal((await confirmarClave(db, id, 'molino27', HOY)).id, id);
  await assert.rejects(confirmarClave(db, id, 'otra-cosa', HOY), /no es tu clave/);
  assert.equal((await entrarConClave(db, `g${gerencia.empresaId}@prueba.ec`, 'molino27', HOY)).id, id);
  // Cinco intentos malos la frenan, aunque después la escriba bien.
  for (let i = 0; i < 5; i++) await assert.rejects(confirmarClave(db, id, 'mala-mala', HOY));
  await assert.rejects(confirmarClave(db, id, 'molino27', HOY), /Espera|minutos/);
  assert.equal((await confirmarClave(db, id, 'molino27', masHoras(HOY, 1))).id, id);

  await guardarDeCentral(gerencia, persona({id, rol: 'empleado'}), ['bodega']);
  await assert.rejects(confirmarClave(db, id, 'molino27', HOY), /desde la app/);
  assert.deepEqual(await suyas(db, id), ['bodega']);
  await guardarDeCentral(gerencia, persona({id, rol: 'dueno'}));
  assert.deepEqual(await suyas(db, id), []);
  assert.equal((await confirmarClave(db, id, 'nueva-27', HOY)).perfil, 'dueno');
});

test('quien no viene de la app central no entra por ella', async () => {
  const {db, gerencia, persona: otra} = await montar();
  const pepe = await otra('Pepe', 'empleado', 'bodega');
  assert.equal(await deLaPuerta(db, pepe.actor.id!), null);
  assert.equal(await deLaPuerta(db, gerencia.actor.id!), null);
  assert.equal(await deLaPuerta(db, 'cualquier cosa'), null);
  await assert.rejects(confirmarClave(db, gerencia.actor.id!, 'una-clave', HOY));
});

test('la espera de la clave vence, no se falsifica y no sirve como sesión', () => {
  const e = firmarEspera('u1', '/panel', HOY);
  assert.deepEqual([leerEspera(e, HOY)?.quien, leerEspera(e, HOY)?.ir], ['u1', '/panel']);
  assert.equal(leerEspera(e, new Date(HOY.getTime() + ESPERA_MS)), null);
  assert.equal(leerEspera(e.replace('.', 'x.'), HOY), null);
  assert.equal(leerToken(e), null);
  for (const malo of [undefined, '', '.', 'a.b']) assert.equal(leerEspera(malo, HOY), null);
});

test('si la Torre vuelve a funcionar sola, basta con darle un PIN', async () => {
  const {db, gerencia} = await montar();
  const {id} = await guardarDeCentral(gerencia, persona(), ['cocina']);
  const pin = await nuevoPin(gerencia, id);
  const [{codigo}] = await db.select().from(empresas).where(eq(empresas.id, gerencia.empresaId));
  assert.equal((await entrarConPin(db, {codigo, usuario: 'rosaguaman', pin}, HOY)).id, id);
});

test('los avisos salen por la app central; si ahí no tiene teléfono, por el suyo; si no contesta, se reintenta', async () => {
  const {t, a, gerencia, db} = await listo(await abrirPglite());
  const {id} = await guardarDeCentral(gerencia, persona(), ['bodega']);
  const vasos = await t('menaje.vasos');
  await db.delete(avisos);
  const cartas: [string, Carga][] = [];
  const ahora = a(gerencia, -30).ahora;
  const poner = async () => (await db.insert(avisos).values({clave: randomUUID(), empresaId: gerencia.empresaId, usuarioId: id, nivel: 3, titulo: 'Contar vasos', texto: 'Ya', tareaIds: [vasos.id], creadoEn: ahora, enviarDesde: ahora}).returning())[0].id;
  const nadie = async () => { throw new Error('no debía usar el teléfono'); };

  let aviso = await poner();
  assert.equal(await repartir(db, nadie, ahora, async (u, c) => { cartas.push([u, c]); return true; }), 1);
  assert.deepEqual([cartas.length, cartas[0][0], cartas[0][1].id, cartas[0][1].ruta], [1, id, aviso, '/turno']);
  assert.equal(await repartir(db, nadie, ahora, async () => true), 0);

  aviso = await poner();
  assert.equal(await repartir(db, nadie, ahora, async () => { throw new Error('apagada'); }), 0);
  let [fila] = await db.select().from(avisos).where(eq(avisos.id, aviso));
  assert.deepEqual([fila.enviadoEn, fila.error], [null, 'apagada']);
  assert.equal(await repartir(db, nadie, masHoras(ahora, 0.05), async () => true), 1);

  await suscribir({...gerencia, actor: {id, nombre: 'Rosa', perfil: 'empleado'}}, 'https://web.push.apple.com/rosa', {p256dh: 'x', auth: 'y'});
  await poner();
  let propios = 0;
  assert.equal(await repartir(db, async () => { propios++; return 'ok'; }, ahora, async () => false), 1);
  assert.equal(propios, 1);
});

test('las áreas de cada quien se cambian sin tocar lo que ya tiene a cargo', async () => {
  const {t, a, gerencia, db, persona: otra} = await listo(await abrirPglite());
  const {id} = await guardarDeCentral(gerencia, persona(), ['bodega']);
  const vasos = await t('menaje.vasos');
  await tomar(a({...gerencia, actor: {id, nombre: 'Rosa', perfil: 'empleado'}}, -30), [vasos.id]);
  const todas = await db.select().from(areas).where(eq(areas.empresaId, gerencia.empresaId));
  const de = (c: string) => todas.find((x) => x.clave === c)!.id;
  await cambiarAreas(gerencia, id, [de('cocina'), de('restaurante'), de('cocina')]);
  assert.deepEqual(await suyas(db, id), ['cocina', 'restaurante']);
  assert.equal((await db.select().from(tareas).where(eq(tareas.id, vasos.id)))[0].tomadaPor, id);
  // La puerta ya no le vuelve a poner las de su puesto.
  await guardarDeCentral(gerencia, persona({id}), ['bodega']);
  assert.deepEqual(await suyas(db, id), ['cocina', 'restaurante']);
  await assert.rejects(cambiarAreas(gerencia, id, []), /al menos un área/);
  const ajena = await montar(undefined, db);
  const [deOtros] = await db.select().from(areas).where(eq(areas.empresaId, ajena.empresaId));
  await assert.rejects(cambiarAreas(gerencia, id, [deOtros.id]), /no existe/);
  await assert.rejects(cambiarAreas(ajena.gerencia, id, [deOtros.id]));
  await assert.rejects(cambiarAreas(await otra('Luis', 'empleado', 'bodega'), id, [de('cocina')]));
});

test('los espacios se agregan, se cambian y se quitan; con algo reservado no se quita', async () => {
  const {db, gerencia, persona: otra} = await montar();
  const activos = async () => (await catalogo(gerencia)).recursos.map((r) => [r.nombre, r.capacidad]);
  const antes = (await activos()).length;
  await guardarRecurso(gerencia, {nombre: '  Salón   Azul ', capacidad: 80});
  assert.deepEqual((await activos()).at(-1), ['Salón Azul', 80]);
  await assert.rejects(guardarRecurso(gerencia, {nombre: 'salón azul', capacidad: null}), /Ya existe/);
  for (const c of [0, -1, 1.5]) await assert.rejects(guardarRecurso(gerencia, {nombre: 'Otro', capacidad: c}), /capacidad/);
  await assert.rejects(guardarRecurso(await otra('Luis', 'empleado', 'bodega'), {nombre: 'Otro', capacidad: null}));
  const [azul] = await db.select().from(recursos).where(and(eq(recursos.empresaId, gerencia.empresaId), eq(recursos.nombre, 'Salón Azul')));
  await guardarRecurso(gerencia, {id: azul.id, nombre: 'Salón Verde', capacidad: 200});
  await reservar(gerencia, evento([azul.id]));
  await assert.rejects(quitarRecurso(gerencia, azul.id), /reservado para «Congreso Andino»/);
  await quitarRecurso({...gerencia, ahora: masHoras(HOY, 24 * 40)}, azul.id);
  assert.equal((await activos()).length, antes);
  // Si vuelve, es el mismo, con su historia.
  await guardarRecurso(gerencia, {nombre: 'Salón Verde', capacidad: 90});
  const [otraVez] = await db.select().from(recursos).where(eq(recursos.id, azul.id));
  assert.deepEqual([otraVez.activo, otraVez.capacidad], [true, 90]);
});

test('el puesto sugiere áreas que existen, con o sin tildes', () => {
  assert.deepEqual(areasDePuesto('hotel-eventos', 'LAVANDERIA'), ['lavanderia']);
  assert.deepEqual(areasDePuesto('hotel-eventos', 'Camarera de pisos'), ['habitaciones']);
  assert.deepEqual(areasDePuesto('hotel-eventos', 'Otro cargo'), []);
  assert.deepEqual(areasDePuesto('ferreteria', 'Bodeguero'), []);
  assert.deepEqual(areasDePuesto('hotel-eventos', null), []);
});

test('conectada, la llave es suya y ninguna empresa de más', async () => {
  const db = await abrirPglite();
  await assert.rejects(ctxCentral(db, 'La app', HOY), /EMPRESA_NOMBRE/);
  const id = await instalarEmpresa(db, {EMPRESA_NOMBRE: 'Prueba'});
  assert.equal((await ctxCentral(db, 'La app', HOY)).empresaId, id);
});
