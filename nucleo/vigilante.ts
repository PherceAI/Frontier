import {and, asc, eq, gt, inArray, isNull, like, lte, min, ne, notInArray, sql} from 'drizzle-orm';
import {areas, avisos, bloqueos, empresas, excepciones, operaciones, tareas, turnos, usuarios} from '../lib/db/schema.ts';
import {enumerar} from '../lib/cambios.ts';
import {cuando, faltan, fechaLocal, horaLocal} from '../lib/fechas.ts';
import {avisar, directorio, saleEn, type Persona} from './avisos.ts';
import {registrar} from './bitacora.ts';
import {comoTorre, empresaDe, enTransaccion, ErrorNucleo, exigirPerfil, type Ctx} from './ctx.ts';
import {antesDeLaNoche, enSilencio, esperaMin, preguntaSiYa, respondida, silencio, sinNadieSeguro, ultimoTercio} from './cumplimiento.ts';
import {ponerRutinas} from './encargos.ts';
import {buscar, noContesta, otraRonda, porGerencia, quienPuede} from './pasar.ts';
import {ponerDeFuentes} from './piloto.ts';
import {ENCARGO, esEncargo} from './reglas.ts';
import {liberarVencidas} from './reservas.ts';
import {nivelTarea, zonaDe} from './semaforo.ts';
import {dar, dejarAlRelevo} from './tareas.ts';

// El vigilante: cada vuelta mira la operación completa y avisa a quien corresponde. Repetirla no repite avisos.
// Cada pregunta espera respuesta: si no llega se insiste, y si sigue el silencio lo sabe Gerencia (ver cumplimiento.ts).
// Nivel 1, aliado: al área. Nivel 2, operativo: a Gerencia. Nivel 3, crítico: a Gerencia y al Dueño.

const MIN = 60_000;
const HORA = 60 * MIN;
/** Un turno que nadie cerró no puede contar como alguien presente. */
const TURNO_MAXIMO_H = 16;
/** Antes de esta hora es normal que todavía no haya nadie en turno. */
const HORA_DE_TURNOS = '09:00';
const LUGAR_POR_PERDER_H = 6;
/** Si a alguien se le acaba de escribir por un evento, el recordatorio espera. */
const RESPIRO_MIN = 30;
/** A esta distancia del inicio se pasa lista. */
const LISTA_H = 1;
/** «Lo estoy viendo» da aire, no silencia para siempre: veces la espera normal. */
const ATENDIDO = 4;
/** De noche solo se despierta a alguien por lo que empieza dentro de estas horas o ya está pasando. */
const URGE_H = 6;

const cosas = (t: {titulo: string}[]) => enumerar(t.map((x) => x.titulo));
const cuantas = (n: number) => `${n} ${n === 1 ? 'tarea' : 'tareas'}`;
const corto = (nombre: string) => nombre.split(' ')[0];
const quedan = (d: Date, ahora: Date) => faltan(d, ahora).replace(/^en /, '');
type Suya = {t: {titulo: string}; op: {id: string; clase: string; titulo: string}};
/** «, para «Congreso»». Una orden suelta ya lo dice en su título. */
const paraEventos = (g: Suya[]) => { const e = [...new Set(g.filter((y) => !esEncargo(y.op)).map((y) => `«${y.op.titulo}»`))]; return e.length ? `, para ${enumerar(e)}` : ''; };
/** Todas las del mismo expediente lo llevan; si se juntan varias órdenes, ninguno. */
const suExpediente = (g: Suya[]) => (new Set(g.map((y) => y.op.id)).size === 1 ? g[0].op.id : undefined);

/** Tareas que ya se pueden hacer y siguen abiertas, con su aviso de ayuda si lo hay. */
const abiertas = (tx: Ctx) => tx.db.select({t: tareas, area: areas.nombre, clave: areas.clave, op: operaciones, b: bloqueos, por: usuarios.nombre}).from(tareas)
  .innerJoin(areas, eq(areas.id, tareas.areaId)).innerJoin(operaciones, eq(operaciones.id, tareas.operacionId))
  .leftJoin(bloqueos, and(eq(bloqueos.tareaId, tareas.id), isNull(bloqueos.resueltoEn))).leftJoin(usuarios, eq(usuarios.id, bloqueos.reportadoPor))
  .where(and(eq(tareas.empresaId, tx.empresaId), notInArray(tareas.estado, ['verificada', 'cancelada']), lte(tareas.activaEn, tx.ahora), inArray(operaciones.estado, ['confirmada', 'en_ejecucion', 'por_liquidar'])))
  .orderBy(asc(operaciones.inicio), asc(areas.orden), asc(tareas.venceEn), asc(tareas.titulo));

type Abierta = Awaited<ReturnType<typeof abiertas>>[number];

function agrupar<T>(filas: T[], llave: (x: T) => string): T[][] {
  const m = new Map<string, T[]>();
  for (const x of filas) m.set(llave(x), [...(m.get(llave(x)) ?? []), x]);
  return [...m.values()];
}

/** El evento empieza y termina solo: nadie tiene que acordarse de cambiarle el estado. */
async function avanzar(tx: Ctx) {
  const pasar = async (de: 'confirmada' | 'en_ejecucion', a: 'en_ejecucion' | 'por_liquidar', hora: typeof operaciones.inicio | typeof operaciones.fin, accion: string) => {
    const movidas = await tx.db.update(operaciones).set({estado: a}).where(and(eq(operaciones.empresaId, tx.empresaId), ne(operaciones.clase, ENCARGO), eq(operaciones.estado, de), lte(hora, tx.ahora))).returning({id: operaciones.id});
    for (const o of movidas) await registrar(tx, {accion, operacionId: o.id});
  };
  await pasar('confirmada', 'en_ejecucion', operaciones.inicio, 'operacion_empezo');
  await pasar('en_ejecucion', 'por_liquidar', operaciones.fin, 'operacion_termino');
}

async function cerrarTurnosOlvidados(tx: Ctx) {
  const limite = new Date(tx.ahora.getTime() - TURNO_MAXIMO_H * HORA);
  const olvidados = await tx.db.update(turnos).set({fin: tx.ahora}).where(and(eq(turnos.empresaId, tx.empresaId), isNull(turnos.fin), lte(turnos.inicio, limite))).returning({id: turnos.usuarioId});
  for (const o of olvidados) {
    await registrar(tx, {accion: 'turno_olvidado', detalle: {usuarioId: o.id}});
    const [u] = await tx.db.select({id: usuarios.id, nombre: usuarios.nombre}).from(usuarios).where(eq(usuarios.id, o.id));
    await dejarAlRelevo(tx, u, null);
  }
}

type Directorio = Awaited<ReturnType<typeof directorio>>;

/** A quién se le habla de una tarea: a quien se la encargaron o se hizo cargo; si ya salió y hay otros en turno, a ellos. */
function destino(quien: Directorio, x: Abierta): {dueno: Persona | null; a: Persona[]} {
  const [suya] = x.t.tomadaPor ? quien.una(x.t.tomadaPor) : [];
  const dueno = suya && (suya.enTurno || !x.t.tomadaEn || !quien.cubierta(x.t.areaId)) ? suya : null;
  return {dueno, a: dueno ? [dueno] : quien.area(x.t.areaId)};
}

/** La hora empieza a contar cuando el aviso llega de verdad, no cuando se escribe. */
async function preguntar(tx: Ctx, g: Abierta[], zona: string, a: Persona[]) {
  const preguntaEn = saleEn(tx.ahora, zona, 1, a.some((p) => p.enTurno));
  await tx.db.update(tareas).set({preguntaEn}).where(inArray(tareas.id, g.map((x) => x.t.id)));
  for (const x of g) x.t.preguntaEn = preguntaEn;
}

/** Una hora antes: o está todo, o se dice exactamente qué falta. Devuelve las tareas que ya quedaron dichas. */
async function pasarLista(tx: Ctx, quien: Directorio, noche: boolean): Promise<Set<string>> {
  const previas = await tx.db.select({t: tareas, area: areas.nombre, op: operaciones, tiene: usuarios.nombre}).from(tareas)
    .innerJoin(areas, eq(areas.id, tareas.areaId)).innerJoin(operaciones, eq(operaciones.id, tareas.operacionId)).leftJoin(usuarios, eq(usuarios.id, tareas.tomadaPor))
    .where(and(eq(tareas.empresaId, tx.empresaId), ne(operaciones.clase, ENCARGO), eq(operaciones.estado, 'confirmada'), gt(operaciones.inicio, tx.ahora), lte(tareas.venceEn, operaciones.inicio), ne(tareas.estado, 'cancelada')))
    .orderBy(asc(operaciones.inicio), asc(areas.orden), asc(tareas.venceEn));
  const ops = new Map<string, typeof previas>();
  for (const x of previas) ops.set(x.op.id, [...(ops.get(x.op.id) ?? []), x]);
  for (const [id, suyas] of ops) {
    const {op} = suyas[0];
    const abiertas_ = suyas.filter((x) => x.t.estado !== 'verificada');
    const fotos = suyas.filter((x) => x.t.porRevisar);
    const n = abiertas_.length + fotos.length;
    if (!n) {
      // La buena noticia no despierta a nadie.
      if (!noche) await avisar(tx, {
        clave: `completo:${id}:${op.versionActual}`, nivel: 1, operacionId: id, a: quien.jefes('gerencia', 'dueno'),
        titulo: `Todo listo para «${op.titulo}»`, texto: `${cuantas(suyas.length)} de ${enumerar([...new Set(suyas.map((x) => x.area))], 6)}, con su prueba. Empieza ${faltan(op.inicio, tx.ahora)}.`,
      });
    } else if (op.inicio.getTime() - tx.ahora.getTime() <= LISTA_H * HORA) {
      const partes = [
        abiertas_.length ? `Falta: ${enumerar(abiertas_.map((x) => `${x.t.titulo} (${x.tiene && x.t.tomadaEn ? corto(x.tiene) : x.area})`), 6)}` : '',
        fotos.length ? `Fotos sin revisar: ${enumerar(fotos.map((x) => x.t.titulo), 6)}` : '',
      ].filter(Boolean);
      await avisar(tx, {
        clave: `lista:${id}:${op.inicio.toISOString()}`, nivel: 3, operacionId: id, tareaIds: fotos.length ? [] : abiertas_.map((x) => x.t.id), a: quien.jefes('gerencia', 'dueno'),
        titulo: `«${op.titulo}» empieza ${faltan(op.inicio, tx.ahora)} y ${n === 1 ? 'falta 1 cosa' : `faltan ${n} cosas`}`, texto: `${partes.join('. ')}.`,
      });
    }
  }
  const dichas = await tx.db.select({ids: avisos.tareaIds}).from(avisos).where(and(eq(avisos.empresaId, tx.empresaId), like(avisos.clave, 'lista:%'), gt(avisos.creadoEn, new Date(tx.ahora.getTime() - 24 * HORA))));
  return new Set(dichas.flatMap((d) => d.ids));
}

export async function revisar(ctx: Ctx): Promise<void> {
  await enTransaccion(comoTorre(ctx), async (tx) => {
    const {ahora} = tx;
    await liberarVencidas(tx);
    await avanzar(tx);
    await cerrarTurnosOlvidados(tx);
    await ponerRutinas(tx);
    await ponerDeFuentes(tx);
    const {politicas, zonaHoraria: zona, pilotoPor} = await empresaDe(tx);
    const quien = await directorio(tx);
    // Una orden suelta no se pregunta al aire: siempre a una persona. Las tareas de un evento sí, a toda el área.
    const solas_ = (await abiertas(tx)).filter((x) => esEncargo(x.op) && !x.t.tomadaPor && !x.b);
    for (const x of solas_) await buscar(tx, x.t, x.op);
    const todas = await abiertas(tx);
    const roja = (x: Abierta) => nivelTarea(x.t, x.op.inicio, ahora, zonaDe(x.op, x.t.critica, politicas.zonaCriticaHoras)) === 'rojo';
    const para = (critico: boolean) => (critico ? quien.jefes('gerencia', 'dueno') : quien.jefes('gerencia'));
    const espera = (x: Abierta) => esperaMin(politicas, x.op, ahora);
    // Lo que dice «quedan 4 h» se escribe cuando se va a leer: de noche se espera a la mañana, salvo lo que urge.
    const noche = enSilencio(ahora, zona);
    const urge = (x: Abierta) => (esEncargo(x.op) ? x.t.critica : x.op.fin > ahora && x.op.inicio.getTime() - ahora.getTime() <= URGE_H * HORA);
    const dichas = await pasarLista(tx, quien, noche);
    const empieza = (op: Abierta['op']) => (esEncargo(op) ? `${op.inicio > ahora ? 'Es' : 'Era'} para ${cuando(op.inicio, ahora, zona)}` : op.inicio > ahora ? `Empieza ${faltan(op.inicio, ahora)}` : op.fin > ahora ? 'Está en curso' : 'Ya terminó');

    // Alguien pidió ayuda. Se reclama contando desde que el primer aviso salió: si el programa estuvo apagado, Gerencia no lo sabía.
    const avisadas = await tx.db.select({id: sql<string>`split_part(${avisos.clave}, ':', 2)`, en: min(avisos.creadoEn)}).from(avisos)
      .where(and(eq(avisos.empresaId, tx.empresaId), like(avisos.clave, 'ayuda:%'))).groupBy(sql`1`);
    for (const x of todas.filter((x) => x.b)) {
      const nivel = roja(x) ? 3 : 2;
      if (noche && nivel === 3 && !urge(x)) continue;
      await avisar(tx, {
        clave: `ayuda:${x.b!.id}:${nivel}`, nivel, operacionId: x.op.id, tareaIds: [x.t.id], a: para(nivel === 3),
        titulo: `${x.area}: ${x.b!.motivo.toLowerCase()}`, texto: `${x.por} espera respuesta para «${x.op.titulo}». ${empieza(x.op)}.`,
      });
      // Gerencia también tiene que contestar. Quien pide ayuda no puede quedarse hablando solo.
      if (noche) continue;
      const b = x.b!;
      const lleva = (ahora.getTime() - (b.atendidoEn ?? saleEn(avisadas.find((v) => v.id === b.id)?.en ?? ahora, zona, 2, false)).getTime()) / MIN;
      const comun = {nivel: 2 as const, operacionId: x.op.id, tareaIds: [x.t.id]};
      const que = `${b.motivo} (${x.t.titulo})${paraEventos([x])}. ${empieza(x.op)}.`;
      if (b.atendidoEn) {
        if (lleva >= ATENDIDO * espera(x)) await avisar(tx, {...comun, clave: `ayuda:${b.id}:abierta`, a: quien.una(b.atendidoPor!), titulo: `Sigue abierto: ${b.motivo.toLowerCase()}`, texto: `Dijiste que lo estabas viendo. ${x.por} todavía espera la solución para «${x.op.titulo}».`});
      } else {
        if (lleva >= espera(x)) await avisar(tx, {...comun, clave: `ayuda:${b.id}:insiste`, a: quien.jefes('gerencia'), titulo: `${corto(x.por!)} sigue esperando tu respuesta`, texto: que});
        // Mientras Gerencia no decide, alguien pudo haberse desocupado: Torre vuelve a preguntarles.
        if (b.sinQuien && lleva >= 2 * espera(x) && await otraRonda(tx, x.t, x.op)) continue;
        if (lleva >= 2 * espera(x) && nivel !== 3) await avisar(tx, {...comun, clave: `ayuda:${b.id}:dueno`, a: quien.jefes('dueno'), titulo: `Gerencia no ha respondido a ${x.area}`, texto: que});
      }
    }

    const libres = todas.filter((x) => !x.b).map((x) => ({...x, ...destino(quien, x)}));
    type Libre = (typeof libres)[number];
    /** Lo de cada evento va junto. Las órdenes sueltas de un área también, para no llenarle el teléfono. */
    const porArea = (x: Libre) => `${esEncargo(x.op) ? 'dia' : x.op.id}:${x.t.areaId}`;
    /** Las de un evento comparten el plazo; dos órdenes sueltas con el mismo plazo pueden haber empezado a distinta hora. */
    const plazo = (x: Libre) => `${esEncargo(x.op) ? `${x.t.activaEn.toISOString()}/` : ''}${x.t.venceEn.toISOString()}`;
    /** Mismo expediente, misma área y misma persona a cargo. */
    const porDueno = (x: Libre) => `${porArea(x)}${x.dueno ? `:${x.dueno.id}` : ''}`;
    const resta = (d: Date) => { const q = quedan(d, ahora); return `${/^1 \D+$/.test(q) ? 'Queda' : 'Quedan'} ${q}`; };
    const la = (g: Libre[]) => (g.length === 1 ? 'la' : 'las');
    const una = (g: Libre[]) => (g.length === 1 ? `«${g[0].t.titulo}»` : cuantas(g.length));
    /** Para mensajes cuyo título ya nombra la tarea. */
    const paraCual = (g: Libre[]) => (g.length > 1 ? `${paraQue(g)}. ` : esEncargo(g[0].op) ? '' : `Para «${g[0].op.titulo}». `);
    const paraQue = (g: Libre[]) => `${cosas(g.map((y) => y.t))}${paraEventos(g)}`;
    /** Quién la pide, si no viene de un evento. */
    const pide = (x: Libre) => (!esEncargo(x.op) ? `Para «${x.op.titulo}», hasta` : `${x.op.origen?.startsWith('rutina:') ? 'Es de la rutina' : `Lo pide ${corto(x.op.cliente)}`}. Es para`);
    const recientes = await tx.db.select({op: avisos.operacionId, a: avisos.usuarioId}).from(avisos).where(and(eq(avisos.empresaId, tx.empresaId), eq(avisos.nivel, 1), gt(avisos.creadoEn, new Date(ahora.getTime() - RESPIRO_MIN * MIN))));
    const recien = (x: Libre) => x.a.some((p) => recientes.some((r) => r.op === x.op.id && r.a === p.id));
    /** Le escribe a quien la tiene o a su área. Dice si alguien no lo sabía. */
    const duerme = (x: Libre) => noche && !x.a.some((p) => p.enTurno);
    const decir = async (g: Libre[], clave: string, titulo: string, texto: string) => {
      if (duerme(g[0])) return false;
      const ops = new Set(g.map((y) => y.op.id));
      const nuevos = await avisar(tx, {clave, nivel: 1, operacionId: suExpediente(g), tareaIds: g.map((y) => y.t.id), a: g[0].a, titulo, texto});
      if (nuevos.length) for (const op of ops) recientes.push(...g[0].a.map((p) => ({op, a: p.id})));
      return nuevos.length > 0;
    };

    // Se pasó la hora: se le pregunta a quien la tiene y lo sabe Gerencia.
    const vencidas = libres.filter((x) => x.t.venceEn < ahora);
    for (const g of agrupar(vencidas, porArea)) {
      if (g.every((x) => dichas.has(x.t.id))) continue;
      const nivel = g.some(roja) ? 3 : 2;
      if (noche && !(nivel === 3 && g.some(urge))) continue;
      const [x] = g;
      const nadie = g.filter((y) => !y.t.tomadaEn).length;
      await avisar(tx, {
        clave: `vencida:${porArea(x)}:${g.at(-1)!.t.venceEn.toISOString()}:${nivel}`, nivel, operacionId: suExpediente(g), tareaIds: g.map((y) => y.t.id), a: para(nivel === 3),
        titulo: `${x.area} no ha confirmado ${cuantas(g.length)}`,
        texto: `${paraQue(g)}. ${nadie === g.length ? 'Nadie se hizo cargo.' : `A cargo: ${enumerar([...new Set(g.flatMap((y) => (y.dueno ? [y.dueno.nombre] : [])))]) || x.area}.`} ${empieza(x.op)}.`,
      });
    }
    for (const g of agrupar(vencidas, (x) => `${porDueno(x)}:${x.t.venceEn.toISOString()}`)) {
      const [x] = g;
      if (await decir(g, `tarde:${porArea(x)}:${x.t.venceEn.toISOString()}`, `Se pasó la hora de ${una(g)}`, `${paraCual(g)}Si ya está, ciérra${la(g)}. Si algo te frena, avisa y te ayudamos.`)) {
        // A quien ya se le había preguntado y calla no se le empieza a contar de nuevo.
        const contestaron = g.filter((y) => !y.t.preguntaEn || respondida(y.t));
        if (contestaron.length) await preguntar(tx, contestaron, zona, x.a);
      }
    }

    // Todavía hay tiempo: se pregunta al activarse.
    const vigentes = libres.filter((x) => x.t.venceEn >= ahora);
    for (const g of agrupar(vigentes.filter((x) => !ultimoTercio(x.t, ahora) && x.t.estado !== 'reconfirmar' && !x.t.preguntaEn && !x.t.tomadaEn), (x) => `${porDueno(x)}:${x.t.activaEn.toISOString()}`)) {
      const [x] = g;
      await decir(g, `activa:${porDueno(x)}:${x.t.activaEn.toISOString()}`, g.length === 1 ? x.t.titulo : `${cuantas(g.length)} para ${x.area}`,
        `${g.length === 1 ? '' : `${cosas(g.map((y) => y.t))}. `}${pide(x)} ${cuando(x.t.venceEn, ahora, zona)}.`);
    }
    for (const g of agrupar(libres.filter((x) => !x.t.preguntaEn && !x.t.respuestaEn && !duerme(x)), porDueno)) await preguntar(tx, g, zona, g[0].a);

    // Nadie contestó: se insiste una vez y, si sigue el silencio, lo sabe Gerencia. Se junta por persona para no llenarle el teléfono.
    const callan = (n: 1 | 2, filas: Libre[]) => agrupar(filas.filter((x) => silencio(x.t, ahora, espera(x), Boolean(x.dueno) || quien.cubierta(x.t.areaId), zona) === n), (x) => `${x.t.areaId}:${x.dueno?.id ?? ''}:${Boolean(x.t.tomadaEn)}`);
    const ultima = (g: Libre[]) => new Date(Math.max(...g.map((x) => (x.t.preguntaEn ?? x.t.venceEn).getTime()))).toISOString();
    for (const g of callan(1, libres)) {
      const [x] = g;
      const encarga = x.dueno && !x.t.tomadaEn && x.t.asignadaPor ? quien.una(x.t.asignadaPor)[0] : null;
      const titulo = !x.dueno ? '¿Quién se encarga?' : x.t.tomadaEn ? `¿Sigues con ${una(g)}?` : `${encarga ? corto(encarga.nombre) : 'Torre'} espera que confirmes`;
      await decir(g, `insiste:${x.t.areaId}:${x.dueno?.id ?? ''}:${ultima(g)}`, titulo,
        `${x.dueno && x.t.tomadaEn ? paraCual(g) : `${paraQue(g)}. `}${!x.dueno ? `Nadie ${la(g)} ha tomado todavía. Si puedes, toca «Yo voy».` : x.t.tomadaEn ? 'Dinos con un toque cómo va.' : `Ábre${la(g)} y toca «Yo voy», o dime si no puedes.`}`);
    }
    const pasadas = new Set<string>();
    for (const callaron of callan(2, libres)) {
      // Quien no contesta no la detiene: Torre le pregunta a otra persona del área. Si ya había dicho que iba, sigue siendo suya hasta que otra diga que sí.
      for (const y of callaron) if (y.dueno?.perfil === 'empleado' && !porGerencia(quien, y.t) && await noContesta(tx, y.t, y.op, y.dueno)) pasadas.add(y.t.id);
      const g = callaron.filter((y) => !pasadas.has(y.t.id) && y.t.venceEn >= ahora);
      if (noche || !g.length) continue;
      const [x] = g;
      const cubierta = quien.cubierta(x.t.areaId);
      // Con el piloto encendido, la Torre misma la pone en manos de alguien antes de molestar a Gerencia. Si esa persona tampoco contesta, sube.
      if (pilotoPor && !x.dueno && cubierta) {
        const [p] = quien.una((await quienPuede(tx, x.t.areaId)) ?? '');
        if (p) { await dar(tx, g.map((y) => y.t), p); continue; }
      }
      await avisar(tx, {
        clave: `silencio:${x.t.areaId}:${x.dueno?.id ?? ''}:${ultima(g)}`, nivel: 2, operacionId: suExpediente(g), tareaIds: g.map((y) => y.t.id), a: quien.jefes('gerencia'),
        titulo: x.dueno ? `${corto(x.dueno.nombre)} no ha ${x.t.tomadaEn ? 'respondido' : 'confirmado'}` : cubierta ? `Nadie se ha hecho cargo en ${x.area}` : `${x.area} no tiene a nadie en turno`,
        texto: `${paraQue(g)}. Vence ${faltan(new Date(Math.min(...g.map((y) => y.t.venceEn.getTime()))), ahora)}. Encárgase${la(g)} a alguien con un toque.`,
      });
    }

    const enMarcha = (x: Libre) => Boolean(x.dueno && x.t.tomadaEn);
    // Alguien va: a la hora que dijo, o a mitad de lo que queda, se le pregunta si ya está. Así nadie cree que ya se hizo.
    for (const x of libres.filter((y) => esEncargo(y.op) && enMarcha(y) && !pasadas.has(y.t.id))) {
      const hora = preguntaSiYa(x.t, espera(x));
      if (!hora || ahora < hora) continue;
      if (await decir([x], `yaesta:${x.t.id}:${hora.toISOString()}`, `¿Ya está «${x.t.titulo}»?`, `${pide(x)} ${cuando(x.t.venceEn, ahora, zona)}. Dime con un toque.`)) await preguntar(tx, [x], zona, x.a);
    }
    // Se va la mitad del plazo y nadie ha dicho que va. Torre sigue buscando, pero Gerencia ya lo sabe.
    for (const x of noche ? [] : vigentes.filter((y) => esEncargo(y.op) && sinNadieSeguro(y.t, ahora))) {
      const [ahora_] = (await tx.db.select({nombre: usuarios.nombre}).from(tareas).innerJoin(usuarios, eq(usuarios.id, tareas.tomadaPor)).where(eq(tareas.id, x.t.id)));
      await avisar(tx, {
        clave: `buscando:${x.t.id}:${x.t.reclamos}`, nivel: 2, operacionId: x.op.id, tareaIds: [x.t.id], a: quien.jefes('gerencia'), titulo: `Busco quién vaya por «${x.t.titulo}»`,
        texto: `No ha podido ${enumerar(x.t.noPueden.flatMap(quien.una).map((p) => corto(p.nombre)))}.${ahora_ ? ` Le estoy preguntando a ${corto(ahora_.nombre)}.` : ''} Es para ${cuando(x.t.venceEn, ahora, zona)}.`,
      });
    }

    // Queda un tercio del plazo: a quien se hizo cargo se le pregunta cómo va; al área se le recuerda.
    const tercio = vigentes.filter((x) => ultimoTercio(x.t, ahora) && !pasadas.has(x.t.id));
    for (const g of agrupar(tercio.filter((x) => !esEncargo(x.op) && enMarcha(x) && respondida(x.t) && ahora.getTime() - x.t.respuestaEn!.getTime() >= espera(x) * MIN), (x) => `${porDueno(x)}:${plazo(x)}`)) {
      const [x] = g;
      if (recien(x)) continue;
      if (await decir(g, `seguimiento:${porDueno(x)}:${plazo(x)}`, `¿Cómo vas con ${una(g)}?`, `${resta(x.t.venceEn)}${paraEventos(g)}. Dinos con un toque cómo va.`)) await preguntar(tx, g, zona, x.a);
    }
    for (const g of agrupar(tercio.filter((x) => !enMarcha(x)), (x) => `${porDueno(x)}:${plazo(x)}`)) {
      const [x] = g;
      if (recien(x)) continue;
      await decir(g, `tercio:${porArea(x)}:${plazo(x)}`, `${resta(x.t.venceEn)}`, `${paraQue(g)}. Si algo te frena, avisa y te ayudamos.`);
    }

    // Trabajo activo y nadie presente. Una vez al día, en horario de trabajo, y solo lo que Gerencia no sepa ya por otro aviso.
    const solas = vigentes.filter((x) => !quien.cubierta(x.t.areaId) && silencio(x.t, ahora, espera(x), Boolean(x.dueno), zona) !== 2);
    if (solas.length && !enSilencio(ahora, zona) && horaLocal(ahora, zona) >= HORA_DE_TURNOS) {
      await avisar(tx, {
        clave: `sinturno:${tx.empresaId}:${fechaLocal(ahora, zona)}`, nivel: 2, tareaIds: solas.map((x) => x.t.id), a: quien.jefes('gerencia'),
        titulo: 'Hay áreas sin nadie en turno', texto: `${enumerar([...new Set(solas.map((x) => x.area))], 6)}: ${cuantas(solas.length)} sin quien ${la(solas)} haga.`,
      });
    }

    // Una reserva está por perder su lugar.
    const porPerder = await tx.db.select({op: operaciones, pendiente: excepciones.id}).from(operaciones).leftJoin(excepciones, and(eq(excepciones.operacionId, operaciones.id), eq(excepciones.estado, 'pendiente')))
      .where(and(eq(operaciones.empresaId, tx.empresaId), eq(operaciones.estado, 'tentativa'), gt(operaciones.expiraEn, ahora), lte(operaciones.expiraEn, new Date(ahora.getTime() + 24 * HORA))));
    for (const {op, pendiente} of porPerder) {
      if (noche || ahora < antesDeLaNoche(new Date(op.expiraEn!.getTime() - LUGAR_POR_PERDER_H * HORA), zona)) continue;
      await avisar(tx, {
        clave: `lugar:${op.id}:${op.expiraEn!.toISOString()}`, nivel: 2, operacionId: op.id, a: quien.jefes(...new Set(['gerencia' as const, ...(pendiente ? politicas.aprobadores : [])])),
        titulo: `«${op.titulo}» pierde su lugar ${faltan(op.expiraEn!, ahora)}`, texto: pendiente ? 'La excepción sigue sin respuesta.' : 'Falta el anticipo o una excepción.',
      });
    }
    await tx.db.update(empresas).set({revisadaEn: ahora}).where(eq(empresas.id, tx.empresaId));
  });
}

/** Un toque desde la Torre: pregunta al área por lo pendiente, o a Gerencia por los avisos sin respuesta. Máximo uno por hora. */
export async function recordar(ctx: Ctx, operacionId: string, a: 'area' | 'gerencia', soloArea?: string): Promise<string[]> {
  exigirPerfil(ctx, 'gerencia', 'dueno');
  return enTransaccion(ctx, async (tx) => {
    const suyas = (await abiertas(tx)).filter((x) => x.op.id === operacionId && Boolean(x.b) === (a === 'gerencia') && (!soloArea || x.clave === soloArea));
    if (!suyas.length) throw new ErrorNucleo('Ya no hay nada pendiente ahí.');
    const quien = await directorio(tx);
    if (a === 'area' && !suyas.some((x) => destino(quien, x).a.length)) throw new ErrorNucleo(`${suyas[0].area} no tiene a nadie asignado. Agrégalo en Equipo.`);
    const hora = tx.ahora.toISOString().slice(0, 13);
    const de = corto(tx.actor.nombre);
    const {zonaHoraria} = await empresaDe(tx);
    const nombres: string[] = [];
    if (a === 'gerencia') {
      nombres.push(...await avisar(tx, {
        clave: `recuerda:${operacionId}:gerencia:${hora}`, nivel: 2, operacionId, tareaIds: suyas.map((x) => x.t.id), a: quien.jefes('gerencia'),
        titulo: `${de} pregunta por ${enumerar([...new Set(suyas.map((x) => x.area))])}`, texto: `${enumerar(suyas.map((x) => x.b!.motivo))}, para «${suyas[0].op.titulo}».`,
      }));
    } else {
      for (const g of agrupar(suyas, (x) => `${x.t.areaId}:${destino(quien, x).dueno?.id ?? ''}`)) {
        const {a: gente} = destino(quien, g[0]);
        const nuevos = await avisar(tx, {
          clave: `recuerda:${operacionId}:${g[0].t.areaId}:${hora}`, nivel: 1, operacionId, tareaIds: g.map((x) => x.t.id), a: gente,
          titulo: `${de} te pregunta cómo vas`, texto: `${cosas(g.map((x) => x.t))}${paraEventos(g)}. Si algo te frena, avisa y te ayudamos.`,
        });
        // La pregunta de una persona también espera respuesta.
        if (nuevos.length) await preguntar(tx, g, zonaHoraria, gente);
        nombres.push(...nuevos);
      }
    }
    if (!nombres.length) throw new ErrorNucleo('Ya se les avisó hace poco. Dales un momento.');
    return [...new Set(nombres)];
  });
}
