import {eq} from 'drizzle-orm';
import {hashClave} from '../auth/clave.ts';
import {aUtc, diaSemana, fechaLocal, sumarDias} from '../fechas.ts';
import {guardarEnCarta} from '../../nucleo/carta.ts';
import {pedirExcepcion, registrarPago} from '../../nucleo/confirmacion.ts';
import type {Ctx} from '../../nucleo/ctx.ts';
import {instalarRubro} from '../../nucleo/instalar.ts';
import {reservar, type NuevaOperacion} from '../../nucleo/reservas.ts';
import {encargar, guardarRutina} from '../../nucleo/encargos.ts';
import {guardarPulsos, type Pulsos} from '../../nucleo/fuentes.ts';
import {guardarDias} from '../../nucleo/numeros.ts';
import {asignar, cerrar, reportar, tomar} from '../../nucleo/tareas.ts';
import {revisar} from '../../nucleo/vigilante.ts';
import {marcarTurno} from '../../nucleo/personal.ts';
import {hotelEventos} from '../../rubros/hotel-eventos.ts';
import {areaDeFuente} from '../../rubros/index.ts';
import type {Db} from './index.ts';
import {areas, empresas, recursos, tareas, usuarioAreas, usuarios, type Perfil} from './schema.ts';

// Hotel ficticio para probar en local. Estas claves son públicas: nunca se cargan en un servidor real.
/** El hotel inventado, en metros. Así se ve el mapa sin escribir el plano de nadie. */
export const PLANO_DEMO = `
  Terraza = terraza @ 6: 0 11 0 13; Cuartos = cuartos @ 1-5: 0 11 0 13;
  Recepción = recepcion @ 0: 0 6 6 13; Restaurante = restaurante @ 0: 6 14 6 13; Quinde = salon @ 0: 0 8 0 6; Cocina = cocina @ 0: 8 14 0 6;
  Cóndor = salon @ 0: 14 24 0 13; Lavandería = lavanderia @ -1: 0 7 2 9; Bodega = bodega @ -1: 7 14 2 9`;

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

  const ofrece = (nombre: string, categoria: string, precioCentavos: number, porPersona = false, incluye: string[] = []) => guardarEnCarta(gerencia(9), {nombre, categoria, precioCentavos, porPersona, incluye});
  await ofrece('Almuerzo ejecutivo', 'alimentacion', 1_250, true, ['Entrada: locro de papa', 'Fuerte: pollo al horno con arroz', 'Ensalada: lechuga y tomate', 'Postre: tres leches', 'Bebida: jugo de mora']);
  await ofrece('Cena de gala', 'alimentacion', 2_400, true, ['Entrada: ceviche de palmito', 'Fuerte: lomo en salsa de champiñones', 'Guarnición: papas al romero', 'Postre: mousse de maracuyá', 'Bebida: gaseosa', 'Brindis: vino espumante']);
  await ofrece('Menú de niños', 'alimentacion', 700, true, ['Fuerte: alitas con papas', 'Postre: helado', 'Bebida: jugo']);
  await ofrece('Micrófono inalámbrico', 'audio', 2_000);
  await ofrece('Proyector y pantalla', 'video', 3_500);
  await ofrece('Mantelería con listones', 'manteleria', 150, true);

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

  // Lo del día a día que no nace de un evento: se pide, alguien lo toma y Torre lo sigue.
  const pedir = (quien: Ctx, titulo: string, area: string, enHoras: number, extra: object = {}) =>
    encargar(quien, {titulo, areaId: deArea.get(area)!, venceEn: new Date(hoy.getTime() + enHoras * 3_600_000), ...extra});
  const foco = await pedir(gerencia(horas(1.2)), 'Cambiar el foco de la 204', 'mantenimiento', 1.5);
  await tomar(gente.get('hugo')!(horas(1)), foco.tareaId);
  const cortina = await pedir(gente.get('nelly')!(horas(0.8)), 'Arreglar la cortina de la 310', 'mantenimiento', 2);
  await tomar(gente.get('hugo')!(horas(0.6)), cortina.tareaId);
  await reportar(gente.get('hugo')!(horas(0.3)), cortina.tareaId, 'Falta el riel, hay que comprarlo');
  const cuna = await pedir(gente.get('carla')!(horas(2)), 'Llevar una cuna a la 112', 'habitaciones', -1);
  await cerrar(gente.get('nelly')!(horas(1.4)), cuna.tareaId, {puntos: []});
  await pedir(gente.get('carla')!(horas(0.1)), 'Toallas extra para la 301', 'lavanderia', 0.75, {critica: true});
  const [todos, lunesYJueves] = [[0, 1, 2, 3, 4, 5, 6], [1, 4]];
  await guardarRutina(gerencia(8), {titulo: 'Recorrer las áreas comunes', areaId: deArea.get('limpieza')!, evidencia: 'confirmacion', puntos: ['Recepción y entrada', 'Baños', 'Pasillos'], dias: todos, desde: '08:00', hasta: '10:00'});
  await guardarRutina(gerencia(8), {titulo: 'Contar la bodega de alimentos', areaId: deArea.get('bodega')!, evidencia: 'confirmacion', dias: lunesYJueves, desde: '09:00', hasta: '12:00'});
  await oirDemo(db, hoy);
}

/** Lo que contarían las otras aplicaciones del hotel ficticio. En local no hay app central que las escuche. */
export async function oirDemo(db: Db, ahora = new Date()) {
  const [e] = await db.select().from(empresas).where(eq(empresas.codigo, DEMO.empresa));
  if (!e) return;
  const id = new Map((await db.select().from(usuarios).where(eq(usuarios.empresaId, e.id))).map((u) => [u.usuario, u.id]));
  const hace = (min: number) => new Date(ahora.getTime() - min * 60_000).toISOString();
  const dicho: Pulsos = {aplicaciones: [
    {id: 'lavanderia', nombre: 'Lavandería', color: '#1d5fd6', url: null, estado: 'ok', pulso: {
      frase: 'Quedan 84 piezas por lavar y la tanda de las 14:00 no se ha registrado.', nivel: 'atencion',
      cifras: [{nombre: 'Por lavar', valor: '84', nivel: 'atencion'}, {nombre: 'Lavadas hoy', valor: '212'}, {nombre: 'Tandas', valor: '5 de 7'}],
      pendientes: [{clave: 'tanda-tarde', texto: 'La tanda de la tarde no se ha registrado', nivel: 'atencion', desde: hace(50), avisado: hace(25), acciones: [{clave: 'recordar', texto: 'Recordárselo a Marta', datos: {que: 'tanda'}}, {clave: 'descansa', texto: 'Marta descansa hoy', explica: 'No se le reclama nada en lo que queda del día.', datos: {persona: 'marta'}}]}],
      personas: [{id: id.get('marta')!, texto: 'Registrar 2 tandas', faltan: 2, hechas: 5}],
      hechos: [{clave: 'tanda-5', en: hace(18), quien: 'Marta Guamán', texto: 'registró la tanda 5, 42 piezas'}],
    }},
    {id: 'limpieza', nombre: 'Limpieza', color: '#3cc8d0', url: null, estado: 'ok', pulso: {
      frase: '9 de 14 áreas limpias. El gimnasio lleva dos días sin limpiarse.', nivel: 'urgente',
      cifras: [{nombre: 'Áreas listas', valor: '9 de 14'}, {nombre: 'Sin hacer', valor: '5', nivel: 'atencion'}, {nombre: 'Personas', valor: '3'}],
      pendientes: [{clave: 'gimnasio', texto: 'El gimnasio lleva dos días sin limpiarse', nivel: 'urgente', desde: hace(2880), acciones: [{clave: 'asignar', texto: 'Asignárselo a Julio', explica: 'Queda a su nombre desde hoy, y también las próximas semanas.', datos: {area: 'gimnasio'}}]}],
      personas: [{id: id.get('julio')!, texto: 'Terminar 3 áreas', faltan: 3, hechas: 4}],
      hechos: [{clave: 'area-lobby', en: hace(7), quien: 'Julio Bravo', texto: 'terminó la recepción'}, {clave: 'area-ascensor', en: hace(31), quien: 'Julio Bravo', texto: 'terminó el ascensor'}],
    }},
    {id: 'inventario', nombre: 'Inventario', color: '#0a7a3f', url: null, estado: 'ok', pulso: {
      frase: 'Quedan 4 productos bajo el mínimo. El conteo de la semana está al día.', nivel: 'atencion',
      cifras: [{nombre: 'Bajo el mínimo', valor: '4', nivel: 'atencion'}, {nombre: 'En las bodegas', valor: '$6.480', dinero: true}, {nombre: 'Se debe', valor: '$1.215,30', dinero: true}],
      pendientes: [{clave: 'aceite', texto: 'Queda aceite para un día', nivel: 'atencion'}, {clave: 'vencidos', texto: 'Hay 3 productos vencidos en la bodega', nivel: 'atencion', monto: 46.8, acciones: [{clave: 'recordar', texto: 'Recordárselo a Pepe', datos: {pendiente: 'vencidos'}}]}],
      personas: [], hechos: [{clave: 'mov-26', en: hace(12), quien: 'Pepe Ruiz', texto: 'sacó 6 litros de leche para Cocina'}],
    }},
    {id: 'examenes', nombre: 'Evaluaciones', color: '#6b1d6e', url: null, estado: 'nueva'},
  ]};
  const ctx: Ctx = {db, empresaId: e.id, actor: {id: null, nombre: 'Torre', perfil: 'gerencia'}, ahora};
  await guardarPulsos(ctx, dicho, (app) => areaDeFuente(e.rubro, app));
  await guardarDias(ctx, {aplicaciones: diasDemo(fechaLocal(ahora, e.zonaHoraria))});
}

/** Dos meses inventados, siempre los mismos: el hotel se llena los fines de semana y hace poco las lavadoras empezaron a salir a medias. */
export function diasDemo(hoy: string) {
  const lavanderia: Record<string, Record<string, number>> = {};
  const limpieza: Record<string, Record<string, number>> = {};
  const inventario: Record<string, Record<string, number>> = {};
  for (let i = 60; i >= 0; i--) {
    const dia = sumarDias(hoy, -i);
    const vaiven = ((i * 37) % 11) - 5;
    const lleno = [5, 6].includes(diaSemana(dia));
    const habitaciones = (lleno ? 34 : 19) + (vaiven >> 1);
    const bajo = Math.round(habitaciones * 5.1 + vaiven * 2);
    const quedo = Math.max(0, (lleno ? 38 : 9) + vaiven);
    const lavado = bajo - (vaiven > 2 ? 6 : 0);
    lavanderia[dia] = {habitaciones, huespedes: Math.round(habitaciones * 1.8), bajo, lavado, quedo, ciclos: Math.round(lavado / (i < 8 ? 17 : 25)), faltas: vaiven > 3 ? 1 : 0};
    inventario[dia] = {hotel: Math.round(habitaciones * (i < 8 ? 415 : 310) + vaiven * 90) / 100, restaurante: (lleno ? 148 : 92) + vaiven * 3, perdido: vaiven > 3 ? 6.4 : 0, salidas: 9 + (vaiven >> 1), sinanotar: vaiven < -3 ? 1 : 0};
    limpieza[dia] = {turnos: 14, completos: 14 - (lleno ? 4 : 1) - (vaiven > 3 ? 1 : 0)};
  }
  return {
    lavanderia: {numeros: {habitaciones: {nombre: 'Habitaciones ocupadas'}, bajo: {nombre: 'Ropa que bajó', unidad: 'prendas'}, lavado: {nombre: 'Ropa lavada', unidad: 'prendas'}, quedo: {nombre: 'Ropa que quedó sin lavar', unidad: 'prendas', mejor: 'menos'}, ciclos: {nombre: 'Ciclos de lavado', unidad: 'ciclos'}}, dias: lavanderia},
    limpieza: {numeros: {turnos: {nombre: 'Turnos que tocaban', unidad: 'turnos'}, completos: {nombre: 'Turnos completos y a tiempo', unidad: 'turnos', mejor: 'mas'}}, dias: limpieza},
    inventario: {numeros: {hotel: {nombre: 'Lo que usó el hotel', unidad: '$'}, restaurante: {nombre: 'Lo que usó el restaurante', unidad: '$'}, perdido: {nombre: 'Lo que se botó o faltó al contar', unidad: '$', mejor: 'menos'}, salidas: {nombre: 'Salidas anotadas', unidad: 'salidas'}, sinanotar: {nombre: 'Entradas a bodega sin anotar', unidad: 'entradas', mejor: 'menos'}}, dias: inventario},
  };
}
