import {eq} from 'drizzle-orm';
import {hashClave} from '../auth/clave.ts';
import {aUtc, fechaLocal, sumarDias} from '../fechas.ts';
import {pedirExcepcion, registrarPago} from '../../nucleo/confirmacion.ts';
import type {Ctx} from '../../nucleo/ctx.ts';
import {instalarRubro} from '../../nucleo/instalar.ts';
import {reservar, type NuevaOperacion} from '../../nucleo/reservas.ts';
import {cerrar} from '../../nucleo/tareas.ts';
import {marcarTurno} from '../../nucleo/personal.ts';
import {hotelEventos} from '../../rubros/hotel-eventos.ts';
import type {Db} from './index.ts';
import {areas, empresas, recursos, tareas, usuarioAreas, usuarios, type Perfil} from './schema.ts';

// Hotel ficticio para probar en local. Estas claves son públicas: nunca se cargan en un servidor real.
export const DEMO = {
  empresa: 'mirador',
  dueno: 'dueno@mirador.demo',
  gerencia: 'gerencia@mirador.demo',
  clave: 'mirador-demo',
  pin: '2580',
  empleados: [
    {nombre: 'Pepe Ruiz', usuario: 'pepe', areas: ['bodega']},
    {nombre: 'Ana Lema', usuario: 'ana', areas: ['bodega', 'montaje']},
    {nombre: 'Luis Mora', usuario: 'luis', areas: ['audio']},
    {nombre: 'Rosa Paguay', usuario: 'rosa', areas: ['cocina']},
    {nombre: 'Carla Vega', usuario: 'carla', areas: ['recepcion', 'cobranza']},
  ],
};

/** Crea el hotel demo una sola vez. La historia se arma con el mismo núcleo que usa la app. */
export async function sembrarDemo(db: Db, hoy = new Date()) {
  if ((await db.select().from(empresas).limit(1)).length) return;
  const empresaId = await instalarRubro(db, hotelEventos, {codigo: DEMO.empresa, nombre: 'Hotel Mirador'});
  const zona = 'America/Guayaquil';
  const deArea = new Map((await db.select().from(areas).where(eq(areas.empresaId, empresaId))).map((a) => [a.clave, a.id]));
  const salon = new Map((await db.select().from(recursos).where(eq(recursos.empresaId, empresaId))).map((r) => [r.nombre, r.id]));
  const [claveHash, pinHash] = await Promise.all([hashClave(DEMO.clave), hashClave(DEMO.pin)]);

  const persona = async (nombre: string, perfil: Perfil, extra: object, claves: string[] = []) => {
    const [u] = await db.insert(usuarios).values({empresaId, nombre, perfil, ...extra}).returning();
    if (claves.length) await db.insert(usuarioAreas).values(claves.map((c) => ({empresaId, usuarioId: u.id, areaId: deArea.get(c)!})));
    return (diasAtras = 0): Ctx => ({db, empresaId, actor: {id: u.id, nombre, perfil}, ahora: new Date(hoy.getTime() - diasAtras * 86_400_000)});
  };
  await persona('Diana Torres', 'dueno', {correo: DEMO.dueno, claveHash});
  const gerencia = await persona('Gabriel Silva', 'gerencia', {correo: DEMO.gerencia, claveHash});
  const gente = new Map<string, (d?: number) => Ctx>();
  for (const e of DEMO.empleados) gente.set(e.usuario, await persona(e.nombre, 'empleado', {usuario: e.usuario, pinHash}, e.areas));

  const en = (dias: number, hora: string) => aUtc(sumarDias(fechaLocal(hoy, zona), dias), hora, zona)!;
  const crear = async (diasAtras: number, n: Omit<NuevaOperacion, 'contacto' | 'notas' | 'recursoIds'>, salones: string[], anticipo?: number) => {
    const g = gerencia(diasAtras);
    const {id} = await reservar(g, {...n, contacto: null, notas: null, recursoIds: salones.map((s) => salon.get(s)!)});
    if (anticipo) await registrarPago(g, id, anticipo, 'Transferencia');
    return id;
  };
  const item = (descripcion: string, categoria: string, cantidad = 1) => ({descripcion, categoria, cantidad});

  const congreso = await crear(6, {
    titulo: 'Congreso Andino de Turismo', cliente: 'Cámara de Turismo', inicio: en(2, '18:00'), fin: en(2, '22:00'), cantidad: 150, totalCentavos: 240_000,
    montaje: 'Auditorio', items: [item('Micrófono inalámbrico', 'audio', 2), item('Proyector', 'video'), item('Coffee break', 'alimentacion', 150)],
  }, ['Salón Cóndor'], 120_000);
  await crear(5, {
    titulo: 'Taller de seguridad industrial', cliente: 'Cementos del Centro', inicio: en(1, '09:00'), fin: en(1, '13:00'), cantidad: 18, totalCentavos: 38_000,
    montaje: 'Escuela', items: [item('Proyector', 'video')],
  }, ['Salón Quinde'], 38_000);
  await crear(3, {
    titulo: 'Boda Paredes León', cliente: 'Familia Paredes', inicio: en(12, '19:00'), fin: en(13, '02:00'), cantidad: 180, totalCentavos: 620_000,
    montaje: 'Banquete', items: [item('Amplificación', 'audio'), item('Cena de tres tiempos', 'alimentacion', 180)],
  }, ['Salón Cóndor'], 310_000);
  const sesion = await crear(0, {
    titulo: 'Sesión solemne', cliente: 'Municipio', inicio: en(6, '10:00'), fin: en(6, '12:00'), cantidad: 60, totalCentavos: 85_000,
    montaje: 'Auditorio', items: [item('Micrófono de podio', 'audio')],
  }, ['Salón Quinde']);
  await pedirExcepcion(gerencia(), sesion, 'Entidad pública: paga a los 30 días con orden de compra.');

  // Bodega ya contó casi todo para el congreso, y faltan vasos.
  await marcarTurno(gente.get('pepe')!(), true);
  await marcarTurno(gente.get('rosa')!(), true);
  for (const t of await db.select().from(tareas).where(eq(tareas.operacionId, congreso))) {
    if (t.clave === 'menaje.vasos') await cerrar(gente.get('pepe')!(), t.id, {cantidad: 120});
    else if (t.clave === 'menaje.sillas') await cerrar(gente.get('ana')!(), t.id, {cantidad: 160});
    else if (t.clave.startsWith('menaje.')) await cerrar(gente.get('pepe')!(), t.id, {cantidad: 150});
  }
}
