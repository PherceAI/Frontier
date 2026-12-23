import {eq} from 'drizzle-orm';
import {hashClave} from '../auth/clave.ts';
import {aUtc, fechaLocal, sumarDias} from '../fechas.ts';
import {pedirExcepcion, registrarPago} from '../../nucleo/confirmacion.ts';
import type {Ctx} from '../../nucleo/ctx.ts';
import {instalarRubro} from '../../nucleo/instalar.ts';
import {reservar, type NuevaOperacion} from '../../nucleo/reservas.ts';
import {asignar, cerrar, tomar} from '../../nucleo/tareas.ts';
import {revisar} from '../../nucleo/vigilante.ts';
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
    {nombre: 'Marta Guamán', usuario: 'marta', areas: ['lavanderia']},
    {nombre: 'Hugo Tapia', usuario: 'hugo', areas: ['mantenimiento']},
    {nombre: 'Iván Cedeño', usuario: 'ivan', areas: ['restaurante']},
    {nombre: 'Nelly Asqui', usuario: 'nelly', areas: ['habitaciones']},
    {nombre: 'Julio Bravo', usuario: 'julio', areas: ['limpieza', 'montaje']},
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

  // En dos horas: la recta final de un evento. Si cae de noche, a las 10:00 de la mañana siguiente.
  const enDosHoras = new Date(Math.ceil(hoy.getTime() / 3_600_000) * 3_600_000 + 2 * 3_600_000);
  const suDia = fechaLocal(enDosHoras, zona);
  const pronto = enDosHoras < aUtc(suDia, '08:00', zona)! ? aUtc(suDia, '10:00', zona)! : enDosHoras > aUtc(suDia, '19:00', zona)! ? aUtc(sumarDias(suDia, 1), '10:00', zona)! : enDosHoras;
  const almuerzo = await crear(5, {
    titulo: 'Reunión de directorio', cliente: 'Cooperativa Sierra Unida', inicio: pronto, fin: new Date(pronto.getTime() + 3 * 3_600_000), cantidad: 30, totalCentavos: 54_000,
    montaje: 'Mesa imperial', items: [item('Almuerzo ejecutivo', 'alimentacion', 30), item('Micrófono de mesa', 'audio', 2), item('Manteles blancos', 'manteleria', 4)],
  }, ['Terraza'], 54_000);
  // Un grupo que se hospeda tres noches: mueve a casi todo el hotel.
  const grupo = await crear(6, {
    clase: 'grupo', titulo: 'Colegio San Felipe', cliente: 'Turismo Volcanes', inicio: en(1, '14:00'), fin: en(4, '11:00'), cantidad: 42, totalCentavos: 504_000,
    montaje: null, items: [item('Habitación doble', 'hospedaje', 20), item('Habitación simple', 'hospedaje', 2), item('Desayuno buffet', 'alimentacion', 42), item('Fogata de bienvenida', 'otro')],
  }, [], 302_400);
  // Pasó ayer, todo se cumplió y falta cobrar.
  const deAyer = await crear(6, {
    clase: 'grupo', titulo: 'Caminantes del Altar', cliente: 'Andes Trek', inicio: en(-1, '12:00'), fin: en(-1, '15:00'), cantidad: 24, totalCentavos: 33_600,
    montaje: null, items: [item('Almuerzo típico', 'alimentacion', 24)],
  }, [], 16_800);
  const congreso = await crear(6, {
    titulo: 'Congreso Andino de Turismo', cliente: 'Cámara de Turismo', inicio: en(2, '18:00'), fin: en(2, '22:00'), cantidad: 150, totalCentavos: 240_000,
    montaje: 'Auditorio', items: [item('Micrófono inalámbrico', 'audio', 2), item('Proyector', 'video'), item('Coffee break', 'alimentacion', 150)],
  }, ['Salón Cóndor'], 120_000);
  const taller = await crear(5, {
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

  const horas = (n: number) => n / 24;
  for (const quien of ['pepe', 'rosa', 'carla', 'marta', 'hugo', 'ivan']) await marcarTurno(gente.get(quien)!(horas(4)), true);

  const deCada = new Map(DEMO.empleados.flatMap((e) => e.areas.map((a) => [deArea.get(a)!, e.usuario] as const)).reverse());
  const suyas = (operacionId: string) => db.select().from(tareas).where(eq(tareas.operacionId, operacionId));
  /** Cada área cumple a la mitad de su plazo. Con `cuenta` cuenta menos de lo que se pide. */
  const cumplir = async (operacionId: string, claves: string[] | null, cuenta: Record<string, number> = {}) => {
    for (const t of await suyas(operacionId)) {
      if (claves && !claves.includes(t.clave) && !(t.clave in cuenta)) continue;
      const ctx = {...gente.get(deCada.get(t.areaId)!)!(), ahora: new Date(Math.min(hoy.getTime(), (t.activaEn.getTime() + t.venceEn.getTime()) / 2))};
      await cerrar(ctx, t.id, {cantidad: cuenta[t.clave] ?? t.cantidadRequerida ?? undefined, puntos: t.puntos});
    }
  };
  await cumplir(deAyer, null);
  await cumplir(almuerzo, ['menaje.vasos', 'menaje.platos', 'menaje.cubiertos', 'menaje.sillas', 'cocina.insumos', 'cocina.camareros', 'manteleria.lavar', 'salon.cliente', 'salon.limpieza', 'audio.pilas']);
  // Al grupo le faltan toallas, y al congreso, vasos.
  await cumplir(grupo, ['hospedaje.huespedes', 'hospedaje.sabanas', 'hospedaje.kits', 'cocina.insumos', 'cocina.camareros'], {'hospedaje.toallas': 60});
  await cumplir(congreso, ['menaje.platos', 'cocina.insumos'], {'menaje.vasos': 120});

  // Las últimas horas, tal como las habría vivido el equipo: unos se hacen cargo, otros no contestan y Gerencia mueve a alguien.
  const activa = async (operacionId: string, clave: string, haceHoras: number) => (await suyas(operacionId)).find((t) => t.clave === clave && t.activaEn.getTime() <= hoy.getTime() - haceHoras * 3_600_000);
  const revision = await activa(grupo, 'hospedaje.revision', 0.5);
  const cubiertos = await activa(congreso, 'menaje.cubiertos', 3);
  const equipoVideo = await activa(taller, 'video.equipo', 0.2);
  await revisar(gerencia(horas(3.5)));
  if (cubiertos) await tomar(gente.get('pepe')!(horas(3)), cubiertos.id);
  await revisar(gerencia(horas(2)));
  if (revision) await tomar(gente.get('hugo')!(horas(0.5)), revision.id);
  if (equipoVideo) await asignar(gerencia(horas(0.2)), equipoVideo.id, gente.get('luis')!().actor.id!);
}
