import {and, asc, eq, isNull} from 'drizzle-orm';
import {areas, bloqueos, operaciones, operacionVersiones, reglas, reservas, tareas, type DatosVersion, type EstadoTarea, type ItemVersion} from '../lib/db/schema.ts';
import {anticipoDe} from '../lib/cotizar.ts';
import {CAMPOS, cambiosEnPalabras, enumerar, type Cambio, type Campo} from '../lib/cambios.ts';
import {avisar, directorio} from './avisos.ts';
import {registrar} from './bitacora.ts';
import {confirmar} from './confirmacion.ts';
import {pagadoDe} from './cotizacion.ts';
import {empresaDe, enTransaccion, ErrorNucleo, exigirPerfil, idActor, operacionDe, type Ctx} from './ctx.ts';
import {explotar, type Derivado} from './reglas.ts';
import {datosDe, exigirLibre, liberarVencidas, sinChoques, validar, type NuevaOperacion} from './reservas.ts';

// Cuando un expediente cambia, el código decide a quién le afecta. Los demás ni se enteran.

type Tarea = typeof tareas.$inferSelect;

/** El precio queda fuera: si cambia, se nota en el total, y eso solo lo ve quien ve el dinero. */
const loQueSeVe = ({descripcion, cantidad, categoria, hora, incluye, veces}: ItemVersion) => ({descripcion, cantidad, categoria, ...(veces && {veces}), ...(hora && {hora}), ...(incluye?.length && {incluye})});

/** A qué se declara sensible una tarea cuando cambia este campo. Los detalles son parte del montaje. */
const toca = (sensibleA: string[], c: Campo) => sensibleA.includes(c === 'detalles' ? 'montaje' : c);

/** Las categorías en las que algo se movió. Si solo cambió la comida, a Audio no se le pregunta nada. */
export function categoriasQueCambian(antes: DatosVersion, despues: DatosVersion): Set<string | null> {
  const [a, b] = [antes, despues].map((d) => d.items.map((i) => ({categoria: i.categoria, texto: JSON.stringify(loQueSeVe(i))})));
  return new Set([...a.filter((x) => !b.some((y) => y.texto === x.texto)), ...b.filter((x) => !a.some((y) => y.texto === x.texto))].map((x) => x.categoria));
}

/** Qué cambió entre dos versiones, campo por campo. */
export function comparar(antes: DatosVersion, despues: DatosVersion): Cambio[] {
  const de = (d: DatosVersion): Record<Campo, unknown> => ({
    titulo: d.titulo, cliente: d.cliente, contacto: d.contacto, horario: {inicio: d.inicio, fin: d.fin}, cantidad: d.cantidad, ninos: d.ninos ?? 0, recursos: d.recursos,
    montaje: d.montaje, detalles: d.detalles ?? [], items: d.items.map(loQueSeVe), total: d.totalCentavos, notas: d.notas,
  });
  const [a, b] = [de(antes), de(despues)];
  return CAMPOS.filter((c) => JSON.stringify(a[c]) !== JSON.stringify(b[c])).map((campo) => ({campo, antes: a[campo], despues: b[campo]}));
}

export interface Paso {
  /** `recalcular`: no se molesta al área, pero el aviso abierto se recalcula («faltaban 30, ahora 60»). */
  accion: 'crear' | 'reconfirmar' | 'programar' | 'ajustar' | 'recalcular' | 'cancelar';
  area: string;
  clave: string;
  titulo: string;
  faltante?: number;
}

type Previa = Pick<Tarea, 'clave' | 'titulo' | 'detalle' | 'estado' | 'activaEn' | 'cantidadContada' | 'sensibleA'> & {area: string; faltante: number | null};

/**
 * Cruza las tareas que hay con las que pide la nueva versión. Puro: sirve igual para la vista previa y para publicar.
 * La regla de fondo es no molestar de más: quien ya contó suficiente o todavía no empieza no recibe nada.
 */
export function planear(hay: Previa[], pide: Derivado[], cambiados: Campo[], ahora: Date, categorias?: Set<string | null>): Paso[] {
  const pasos: Paso[] = [];
  for (const d of pide) {
    const t = hay.find((x) => x.clave === d.clave);
    const paso = (accion: Paso['accion'], faltante?: number) => pasos.push({accion, area: d.area, clave: d.clave, titulo: d.titulo, faltante});
    if (!t || t.estado === 'cancelada') { paso('crear'); continue; }
    const tocan = cambiados.filter((c) => toca(d.sensibleA, c) && (c !== 'items' || !categorias || !d.categoria || categorias.has(d.categoria)));
    if (!tocan.length) {
      if (t.estado !== 'verificada' && (t.titulo !== d.titulo || t.detalle !== d.detalle)) paso('ajustar');
      continue;
    }
    const soloCantidad = tocan.every((c) => c === 'cantidad') && d.cantidadRequerida !== null && t.cantidadContada !== null;
    const falta = soloCantidad ? d.cantidadRequerida! - t.cantidadContada! : 0;
    if (soloCantidad && t.estado === 'verificada' && falta <= 0) paso('ajustar');
    else if (soloCantidad && t.estado === 'bloqueada' && t.faltante !== null && falta > 0) paso('recalcular', falta);
    // Si cambió la hora y aún no toca, se programa de nuevo. Lo mismo si el área todavía no había empezado.
    else if ((cambiados.includes('horario') && d.activaEn > ahora) || (t.estado === 'pendiente' && t.activaEn > ahora)) paso('programar');
    else paso('reconfirmar');
  }
  for (const t of hay) {
    if (!pide.some((d) => d.clave === t.clave) && t.estado !== 'verificada' && t.estado !== 'cancelada') pasos.push({accion: 'cancelar', area: t.area, clave: t.clave, titulo: t.titulo});
  }
  return pasos;
}

/** Todo lo que hace falta para decidir, sin escribir nada. */
async function preparar(tx: Ctx, id: string, cambio: NuevaOperacion) {
  const op = await operacionDe(tx, id);
  // La clase se elige al reservar y no cambia: de ella dependen las reglas.
  const n = {...cambio, clase: op.clase};
  if (op.estado !== 'tentativa' && op.estado !== 'confirmada') throw new ErrorNucleo('Solo se puede cambiar antes de que empiece y mientras esté vigente.');
  const empresa = await empresaDe(tx);
  const v = await validar(tx, n, empresa);
  await exigirLibre(tx, v.elegidos.map((r) => r.id), v.desde, v.hasta, id);
  const [{datos: antes}] = await tx.db.select().from(operacionVersiones).where(and(eq(operacionVersiones.operacionId, id), eq(operacionVersiones.version, op.versionActual)));
  const datos = datosDe(n, v.elegidos);
  const cambios = comparar(antes, datos);
  const pagado = await pagadoDe(tx, id);
  if (n.totalCentavos < pagado) throw new ErrorNucleo('El valor total no puede ser menor que lo ya pagado.');

  const lasAreas = await tx.db.select().from(areas).where(eq(areas.empresaId, tx.empresaId)).orderBy(asc(areas.orden));
  let hay: (Tarea & {area: string; faltante: number | null})[] = [];
  let pide: Derivado[] = [];
  if (op.estado === 'confirmada') {
    const activas = await tx.db.select().from(reglas).where(and(eq(reglas.empresaId, tx.empresaId), eq(reglas.activa, true))).orderBy(asc(reglas.orden));
    pide = explotar({...datos, inicio: n.inicio, fin: n.fin, via: op.confirmadaVia!}, activas, tx.ahora, empresa.zonaHoraria);
    hay = (await tx.db.select({t: tareas, area: areas.clave, faltante: bloqueos.faltante}).from(tareas).innerJoin(areas, eq(areas.id, tareas.areaId))
      .leftJoin(bloqueos, and(eq(bloqueos.tareaId, tareas.id), isNull(bloqueos.resueltoEn))).where(eq(tareas.operacionId, id)).orderBy(asc(areas.orden), asc(tareas.titulo)))
      .map((x) => ({...x.t, area: x.area, faltante: x.faltante}));
  }
  const campos = cambios.map((c) => c.campo);
  return {op, empresa, v, datos, cambios, campos, pagado, lasAreas, hay, pide, pasos: planear(hay, pide, campos, tx.ahora, categoriasQueCambian(antes, datos))};
}

export interface Efecto {
  clave: string;
  nombre: string;
  /** Vacío: esa área no se entera del cambio. */
  revisan: string[];
  nuevas: string[];
  yaNo: string[];
  /** Se le avisa al publicar. */
  ahora: boolean;
  /** Todavía no le toca: cuando empiece, ya verá lo nuevo. */
  luego: boolean;
}

function efectos(p: Awaited<ReturnType<typeof preparar>>, ahora: Date): Efecto[] {
  const enCurso = (x: Paso) => x.accion === 'reconfirmar' || (x.accion !== 'programar' && [...p.pide, ...p.hay].some((t) => t.clave === x.clave && t.activaEn <= ahora));
  const mueven = p.pasos.filter((x) => ['reconfirmar', 'programar', 'crear', 'cancelar'].includes(x.accion));
  const de = (clave: string, ...acciones: Paso['accion'][]) => p.pasos.filter((x) => x.area === clave && acciones.includes(x.accion)).map((x) => x.titulo);
  return p.lasAreas.filter((a) => p.hay.some((t) => t.area === a.clave && t.estado !== 'cancelada') || p.pasos.some((x) => x.area === a.clave))
    .map((a) => ({clave: a.clave, nombre: a.nombre, revisan: de(a.clave, 'reconfirmar'), nuevas: de(a.clave, 'crear'), yaNo: de(a.clave, 'cancelar'),
      ahora: mueven.some((x) => x.area === a.clave && enCurso(x)), luego: mueven.some((x) => x.area === a.clave && !enCurso(x))}));
}

/** Lo que pasaría si se publica. No guarda nada. */
export async function prever(ctx: Ctx, id: string, n: NuevaOperacion): Promise<{cambios: string[]; areas: Efecto[]}> {
  exigirPerfil(ctx, 'gerencia', 'dueno');
  const p = await preparar(ctx, id, n);
  return {cambios: cambiosEnPalabras(p.cambios, p.empresa.vocabulario, p.empresa.zonaHoraria), areas: efectos(p, ctx.ahora)};
}

/** Publica la versión siguiente: mueve la reserva, ajusta las tareas y avisa solo a quien le afecta. Todo o nada. */
export async function publicarVersion(ctx: Ctx, id: string, n: NuevaOperacion, motivo: string | null): Promise<{version: number; areas: Efecto[]}> {
  exigirPerfil(ctx, 'gerencia', 'dueno');
  return sinChoques(() => enTransaccion(ctx, async (tx) => {
    await liberarVencidas(tx);
    const p = await preparar(tx, id, n);
    if (!p.cambios.length) throw new ErrorNucleo('No hay cambios que publicar.');
    const version = p.op.versionActual + 1;
    const {vocabulario, zonaHoraria, politicas} = p.empresa;
    const palabras = (campos: Campo[]) => cambiosEnPalabras(p.cambios.filter((c) => campos.includes(c.campo)), vocabulario, zonaHoraria);

    await tx.db.delete(reservas).where(eq(reservas.operacionId, id));
    if (p.v.elegidos.length) await tx.db.insert(reservas).values(p.v.elegidos.map((r) => ({empresaId: tx.empresaId, operacionId: id, recursoId: r.id, desde: p.v.desde, hasta: p.v.hasta})));
    const {titulo, cliente, contacto, inicio, fin, cantidad, totalCentavos} = n;
    const [op] = await tx.db.update(operaciones).set({
      titulo, cliente, contacto, inicio, fin, cantidad, totalCentavos, versionActual: version,
      expiraEn: p.op.expiraEn && new Date(Math.min(p.op.expiraEn.getTime(), inicio.getTime())),
    }).where(eq(operaciones.id, id)).returning();
    await tx.db.insert(operacionVersiones).values({empresaId: tx.empresaId, operacionId: id, version, datos: p.datos, motivo, creadoPor: idActor(tx), creadoEn: tx.ahora});
    const areas = efectos(p, tx.ahora);
    await registrar(tx, {
      accion: 'version_publicada', operacionId: id,
      detalle: {version, motivo, cambios: cambiosEnPalabras(p.cambios, vocabulario, zonaHoraria), revisan: areas.filter((a) => a.revisan.length).map((a) => a.nombre)},
    });

    for (const paso of p.pasos) {
      const d = p.pide.find((x) => x.clave === paso.clave);
      const t = p.hay.find((x) => x.clave === paso.clave);
      const soltar = (solucion: string) => tx.db.update(bloqueos).set({resueltoPor: idActor(tx), resueltoEn: tx.ahora, solucion}).where(and(eq(bloqueos.tareaId, t!.id), isNull(bloqueos.resueltoEn)));
      const poner = (cambio: Partial<Tarea>) => tx.db.update(tareas).set({versionOperacion: version, ...cambio}).where(eq(tareas.id, t!.id));
      // Lo que cambió vuelve a preguntarse: la respuesta anterior era para otra cosa.
      const suelta = {tomadaPor: null, tomadaEn: null, asignadaPor: null, preguntaEn: null, respuestaEn: null, cerradaPor: null, cerradaEn: null, porRevisar: false, revisadaPor: null, revisadaEn: null, nota: null, relevo: null, sigueCon: null, noPueden: [], prometeEn: null};
      const limpia = {...suelta, estado: 'pendiente' as EstadoTarea, cantidadContada: null, cambio: null};
      if (paso.accion === 'cancelar') { await soltar('Ya no hace falta'); await poner({estado: 'cancelada', porRevisar: false}); continue; }

      const {area, categoria: _, ...nueva} = d!;
      const textos = {titulo: nueva.titulo, detalle: nueva.detalle, cantidadRequerida: nueva.cantidadRequerida, puntos: nueva.puntos};
      if (paso.accion === 'crear' && !t) await tx.db.insert(tareas).values({...nueva, empresaId: tx.empresaId, operacionId: id, areaId: p.lasAreas.find((a) => a.clave === area)!.id, versionOperacion: version});
      else if (paso.accion === 'crear') await poner({...nueva, ...limpia});
      else if (paso.accion === 'ajustar') await poner(textos);
      else if (paso.accion === 'recalcular') {
        await poner(textos);
        await tx.db.update(bloqueos).set({faltante: paso.faltante, motivo: `Faltan ${paso.faltante} ${t!.unidad}`}).where(and(eq(bloqueos.tareaId, t!.id), isNull(bloqueos.resueltoEn)));
      } else if (paso.accion === 'programar') {
        await soltar('Cambió el expediente');
        await poner({...textos, ...limpia, activaEn: p.campos.includes('horario') ? nueva.activaEn : t!.activaEn, venceEn: nueva.venceEn, margenCorto: nueva.margenCorto});
      } else {
        await soltar('Cambió el expediente');
        // Se conserva el conteo anterior como punto de partida.
        await poner({...textos, ...suelta, estado: 'reconfirmar', venceEn: nueva.venceEn,
          cambio: palabras(p.campos.filter((c) => toca(nueva.sensibleA, c))).join('. ')});
      }
    }

    const quien = await directorio(tx);
    for (const a of areas) {
      const suyas = p.hay.filter((t) => t.area === a.clave);
      // Lo cancelado solo se avisa si el área ya lo tenía en su lista.
      const yaNo = a.yaNo.filter((x) => suyas.some((t) => t.titulo === x && t.activaEn <= tx.ahora));
      if (!a.revisan.length && !yaNo.length) continue;
      const campos = p.campos.filter((c) => suyas.some((t) => toca(t.sensibleA, c)));
      await avisar(tx, {
        clave: `version:${id}:${version}:${a.clave}`, nivel: 1, operacionId: id, titulo: `Cambió «${titulo}»`,
        texto: [...palabras(a.revisan.length ? campos : []), a.revisan.length ? `Revisa otra vez: ${enumerar(a.revisan)}` : '', yaNo.length ? `Ya no hace falta: ${enumerar(yaNo)}` : ''].filter(Boolean).join('. ') + '.',
        a: quien.area(p.lasAreas.find((x) => x.clave === a.clave)!.id),
      });
    }
    // Si bajó el valor y lo ya pagado cubre el anticipo, queda confirmada.
    if (op.estado === 'tentativa' && p.pagado > 0 && p.pagado >= anticipoDe(totalCentavos, politicas.anticipoPct)) await confirmar(tx, op, 'anticipo');
    return {version, areas};
  }));
}
