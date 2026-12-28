import {and, desc, eq, gt, inArray, isNull, notInArray, sql} from 'drizzle-orm';
import {areas as lasAreas, avisos, bitacora, evidencias, fuentes as lasFuentes, tareas} from '../lib/db/schema.ts';
import {aUtc, cuando, faltan, fechaLocal, saludo} from '../lib/fechas.ts';
import {actividad, areasAhora, encargosAbiertos, excepcionesPendientes, franjas, gente, type Alguien, type Franja, type Luz} from './consultas.ts';
import {empresaDe, type Ctx} from './ctx.ts';
import {accionesDe, fuentesDe, origenDe, yaEncargado, type Fuente} from './fuentes.ts';
import {quienEncendio} from './piloto.ts';
import {esEncargo} from './reglas.ts';
import {NIVELES, type Nivel} from './semaforo.ts';

// El parte: lo que la Torre sabe en este momento, contado por ella. Junta los eventos, las órdenes, la gente y las otras aplicaciones,
// y separa lo que marcha solo de lo que espera a una persona. Solo lee y todo sale de datos reales: si no lo sabe, no lo dice.

const HORA = 3_600_000;

/** Algo que no avanza hasta que alguien decida. */
export interface Asunto {
  clave: string;
  tipo: 'ayuda' | 'quien' | 'callada' | 'vencida' | 'foto' | 'excepcion' | 'lugar' | 'fuente';
  nivel: Nivel;
  titulo: string;
  porque: string;
  areaClave: string | null;
  area: string | null;
  tareaIds: string[];
  operacionId: string | null;
  /** Es una orden suelta, sin expediente que abrir. */
  suelta: boolean;
  /** A quién le daría la Torre lo que no tiene dueño, y por qué. */
  propuesta: {id: string; nombre: string; porque: string} | null;
  /** Solo en «quien»: a quién se puede mandar y qué contestó cada persona. */
  posibles: {id: string; nombre: string; como: string}[];
  /** Solo en «ayuda»: lo que falta y si alguien ya dijo que lo está viendo. */
  faltante: number | null;
  atendida: boolean;
  excepcionId: string | null;
  /** Solo en «fuente»: con esto se convierte en una orden. */
  origen: string | null;
  /** Solo en «fuente»: lo que esa aplicación sabe hacer con esto (ver mandar.ts), y dónde se abre. */
  acciones: {clave: string; texto: string; explica: string | null}[];
  app: {nombre: string; url: string | null} | null;
  /** Solo en «fuente»: de cuánto dinero se trata. */
  monto: number | null;
  fotos: string[];
}

/** El día en números. */
export interface Cuentas {enTurno: number; equipo: number; abiertas: number; atrasadas: number; enMarcha: number; hechas: number; aTiempo: number}

const enPalabras = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;
const corto = (nombre: string) => nombre.split(' ')[0];
export type Animo = 'calma' | 'atento' | 'alerta';
export const animoDe = (n: Nivel): Animo => (n === 'rojo' ? 'alerta' : n === 'naranja' ? 'atento' : 'calma');

/** Quién tiene menos cosas entre manos de quienes están en turno en el área. */
function proponer(areaClave: string, personas: Alguien[], carga: Map<string, number>, menos: string | null): Asunto['propuesta'] {
  const de = (p: Alguien) => carga.get(p.id) ?? 0;
  const [p] = personas.filter((x) => x.enTurno && x.areas.includes(areaClave) && x.nombre !== menos).sort((a, b) => de(a) - de(b) || a.areas.length - b.areas.length || a.nombre.localeCompare(b.nombre));
  return p ? {id: p.id, nombre: p.nombre, porque: de(p) ? `En turno, con ${enPalabras(de(p), 'cosa', 'cosas')} entre manos` : 'En turno y con las manos libres'} : null;
}

export async function parte(ctx: Ctx) {
  const e = await empresaDe(ctx);
  const zona = e.zonaHoraria;
  const inicioDelDia = aUtc(fechaLocal(ctx.ahora, zona), '00:00', zona)!;
  const [eventos, ordenes, excepciones, personas, fuentes, piloto, cargas, [dia], deTorre, reciente, ids] = await Promise.all([
    franjas(ctx), encargosAbiertos(ctx), excepcionesPendientes(ctx), gente(ctx), fuentesDe(ctx), quienEncendio(ctx),
    ctx.db.select({id: tareas.tomadaPor, n: sql<number>`count(*)::int`}).from(tareas).where(and(eq(tareas.empresaId, ctx.empresaId), sql`${tareas.tomadaPor} is not null`, notInArray(tareas.estado, ['verificada', 'cancelada']))).groupBy(tareas.tomadaPor),
    ctx.db.select({hechas: sql<number>`count(*)::int`, aTiempo: sql<number>`count(*) filter (where ${tareas.cerradaEn} <= ${tareas.venceEn})::int`}).from(tareas)
      .where(and(eq(tareas.empresaId, ctx.empresaId), eq(tareas.estado, 'verificada'), gt(tareas.cerradaEn, inicioDelDia))),
    ctx.db.select({accion: bitacora.accion, n: sql<number>`count(*)::int`}).from(bitacora).where(and(eq(bitacora.empresaId, ctx.empresaId), isNull(bitacora.actorId), eq(bitacora.actorNombre, 'Torre'), gt(bitacora.en, inicioDelDia))).groupBy(bitacora.accion),
    actividad(ctx, 60), ctx.db.select({id: lasAreas.id, clave: lasAreas.clave}).from(lasAreas).where(eq(lasAreas.empresaId, ctx.empresaId)),
  ]);
  const areas = (await areasAhora(ctx, [...eventos, ...ordenes])).map((a) => ({...a, id: ids.find((x) => x.clave === a.clave)!.id}));
  const carga = new Map(cargas.map((c) => [c.id!, c.n]));
  const nombreDe = new Map(areas.map((a) => [a.clave, a.nombre]));

  const asuntos: Asunto[] = [];
  const nada = {area: null, areaClave: null, tareaIds: [], operacionId: null, suelta: false, propuesta: null, posibles: [], faltante: null, atendida: false, excepcionId: null, origen: null, acciones: [], app: null, monto: null, fotos: [] as string[]};
  const deLuz = (f: Franja, l: Luz) => {
    const suelta = esEncargo(f);
    const comun = {...nada, area: l.area, areaClave: l.areaClave, tareaIds: [l.id], operacionId: f.id, suelta, nivel: l.nivel};
    const para = suelta ? `Era para ${cuando(l.venceEn, ctx.ahora, zona)}` : `Para «${f.titulo}», ${f.inicio > ctx.ahora ? `empieza ${faltan(f.inicio, ctx.ahora)}` : f.fin > ctx.ahora ? 'que está en curso' : 'que ya terminó'}`;
    if (l.porRevisar) return asuntos.push({...comun, clave: `foto:${l.id}`, tipo: 'foto', nivel: 'amarillo', titulo: `Mira la foto de «${l.titulo}»`, porque: `${l.quien ?? l.area} la mandó${suelta ? '' : `, para «${f.titulo}»`}.`});
    if (l.estado === 'verificada' || l.activaEn > ctx.ahora) return;
    if (l.estado === 'bloqueada' && l.sinQuien) return asuntos.push({
      ...comun, clave: `quien:${l.id}`, tipo: 'quien', titulo: `¿Quién va por «${l.titulo}»?`, atendida: l.atendida,
      porque: `${l.motivo}. ${suelta ? `Lo espera ${corto(f.cliente)}, para ${cuando(l.venceEn, ctx.ahora, zona)}` : para}.`,
    });
    if (l.estado === 'bloqueada') return asuntos.push({
      ...comun, clave: `ayuda:${l.id}`, tipo: 'ayuda', titulo: `${l.area}: ${(l.motivo ?? 'pidió ayuda').toLowerCase()}`, atendida: l.atendida, faltante: l.contada !== null && l.requerida !== null ? l.requerida - l.contada : null,
      porque: `${l.quien ?? l.area} espera respuesta en «${l.titulo}». ${suelta ? `Es para ${cuando(l.venceEn, ctx.ahora, zona)}` : para}.`,
    });
    const tarde = ctx.ahora > l.venceEn;
    if (!tarde && !l.callada) return;
    const quien = l.quien ? `${l.quien} ${l.confirmada ? 'la tiene y no responde' : 'no confirma'}` : areas.find((a) => a.clave === l.areaClave)?.enTurno.length ? 'Nadie la ha tomado' : `${l.area} no tiene a nadie en turno`;
    asuntos.push({
      ...comun, clave: `${tarde ? 'vencida' : 'callada'}:${l.id}`, tipo: tarde ? 'vencida' : 'callada', titulo: `«${l.titulo}» ${tarde ? `se atrasó ${faltan(l.venceEn, ctx.ahora).replace('hace ', '')}` : 'sin respuesta'}`,
      porque: `${quien}. ${tarde || !suelta ? para : `Es para ${cuando(l.venceEn, ctx.ahora, zona)}`}.`, propuesta: proponer(l.areaClave, personas, carga, l.quien),
    });
  };
  for (const f of [...eventos, ...ordenes]) for (const l of f.luces) deLuz(f, l);
  const porVer = asuntos.filter((a) => a.tipo === 'foto');
  if (porVer.length) {
    const fotos = await ctx.db.select({id: evidencias.id, tareaId: evidencias.tareaId}).from(evidencias).where(and(eq(evidencias.empresaId, ctx.empresaId), inArray(evidencias.tareaId, porVer.flatMap((a) => a.tareaIds)))).orderBy(desc(evidencias.subidaEn));
    for (const a of porVer) a.fotos = fotos.filter((f) => a.tareaIds.includes(f.tareaId)).map((f) => f.id);
  }
  const sinQuien = asuntos.filter((a) => a.tipo === 'quien');
  if (sinQuien.length) {
    const dijeron = await ctx.db.select({tareaId: bitacora.tareaId, accion: bitacora.accion, actorId: bitacora.actorId, detalle: bitacora.detalle}).from(bitacora)
      .where(and(eq(bitacora.empresaId, ctx.empresaId), inArray(bitacora.tareaId, sinQuien.flatMap((a) => a.tareaIds)), inArray(bitacora.accion, ['tarea_pasada', 'tarea_callada', 'tarea_verificada']))).orderBy(desc(bitacora.id));
    const COMO: Record<string, string> = {tarea_pasada: 'Dijo que no puede ahora', tarea_callada: 'No contestó', tarea_verificada: 'Dijo que ya estaba'};
    for (const a of sinQuien) a.posibles = personas.filter((p) => p.enTurno && p.areas.includes(a.areaClave!)).map((p) => {
      const d = dijeron.find((x) => a.tareaIds.includes(x.tareaId!) && (x.accion === 'tarea_callada' ? (x.detalle as {a?: string}).a === p.nombre : x.actorId === p.id));
      return {id: p.id, nombre: p.nombre, como: d ? COMO[d.accion] : 'No le he preguntado'};
    });
  }
  for (const x of excepciones) asuntos.push({...nada, clave: `excepcion:${x.id}`, tipo: 'excepcion', nivel: 'naranja', titulo: `¿Confirmamos «${x.titulo}» sin anticipo?`, porque: `${x.por}: ${x.motivo}`, operacionId: x.operacionId, excepcionId: x.id});
  const pedidas = new Set(excepciones.map((x) => x.operacionId));
  for (const f of eventos) if (f.estado === 'tentativa' && f.expiraEn && !pedidas.has(f.id) && f.expiraEn.getTime() - ctx.ahora.getTime() <= 24 * HORA) {
    asuntos.push({...nada, clave: `lugar:${f.id}`, tipo: 'lugar', nivel: 'amarillo', titulo: `«${f.titulo}» pierde su lugar ${faltan(f.expiraEn, ctx.ahora)}`, porque: 'Falta el anticipo o una excepción.', operacionId: f.id});
  }

  // Lo que cuentan las otras aplicaciones y todavía nadie tomó como una orden.
  const vivas = fuentes.filter((f) => f.estado === 'viva');
  const cuentan = vivas.flatMap((f) => f.pulso!.pendientes.map((p) => ({f, p, origen: origenDe(f.clave, p.clave)})));
  const encargado = await yaEncargado(ctx, cuentan.map((x) => x.origen));
  for (const {f, p, origen} of cuentan) {
    if (p.nivel === 'bien' || encargado.has(origen)) continue;
    const areaClave = f.areaClave && nombreDe.has(f.areaClave) ? f.areaClave : null;
    asuntos.push({
      ...nada, clave: `fuente:${origen}`, tipo: 'fuente', nivel: p.nivel === 'urgente' ? 'naranja' : 'amarillo', titulo: p.texto,
      porque: `Lo cuenta ${f.nombre}.${p.avisado ? ` Se le recordó ${faltan(new Date(p.avisado), ctx.ahora)}.` : ''}`, origen, acciones: accionesDe(p), app: {nombre: f.nombre, url: f.url}, monto: p.monto ?? null,
      areaClave, area: areaClave && nombreDe.get(areaClave)!, propuesta: areaClave ? proponer(areaClave, personas, carga, null) : null,
    });
  }
  // Lo más grave primero; a igual gravedad, donde alguien está esperando respuesta.
  const ORDEN: Asunto['tipo'][] = ['quien', 'ayuda', 'excepcion', 'vencida', 'callada', 'fuente', 'lugar', 'foto'];
  asuntos.sort((a, b) => NIVELES.indexOf(b.nivel) - NIVELES.indexOf(a.nivel) || ORDEN.indexOf(a.tipo) - ORDEN.indexOf(b.tipo));

  const luces = areas.flatMap((a) => a.luces);
  const enTurno = personas.filter((p) => p.enTurno);
  const cuenta: Cuentas = {
    enTurno: enTurno.length, equipo: personas.length, abiertas: luces.length, atrasadas: luces.filter((l) => l.venceEn < ctx.ahora).length, hechas: dia.hechas, aTiempo: dia.aTiempo,
    enMarcha: luces.filter((l) => l.confirmada && l.estado !== 'bloqueada' && l.venceEn >= ctx.ahora).length,
  };
  const nivel = asuntos[0]?.nivel ?? 'verde';
  const n = (accion: string) => deTorre.find((x) => x.accion === accion)?.n ?? 0;
  /** Lo que hizo hoy sin que nadie se lo pidiera. */
  const sola = {avisos: n('aviso_enviado'), encargos: n('tarea_asignada'), ordenes: n('encargo_creado')};
  return {
    empresa: e.nombre, zona, ahora: ctx.ahora, eventos, ordenes, areas, personas, fuentes, asuntos, cuenta, nivel, animo: animoDe(nivel), piloto, sola, carga, reciente,
    saluda: `${saludo(ctx.ahora, zona)}, ${corto(ctx.actor.nombre)}`, dice: loQueDice(ctx, zona, asuntos, cuenta, eventos, fuentes), repaso: elRepaso(cuenta),
  };
}
export type Parte = Awaited<ReturnType<typeof parte>>;

/** Cuánto espera por alguien, dicho en una frase. En pantalla lo dice el botón que guarda la lista. */
export function cuantoEspera(asuntos: Asunto[]): string[] {
  if (!asuntos.length) return [];
  const graves = asuntos.filter((a) => a.nivel === 'rojo' || a.nivel === 'naranja').length;
  if (!graves) return [`Hay ${enPalabras(asuntos.length, 'cosa', 'cosas')} para cuando tengas un momento.`];
  return [`${asuntos.length === 1 ? 'Una cosa te necesita' : `${asuntos.length} cosas te necesitan`}${graves < asuntos.length ? `, ${graves} con prisa` : ''}.`];
}

/** Lo primero que dice al abrir. Una idea por frase, la más importante primero. */
function loQueDice(ctx: Ctx, zona: string, asuntos: Asunto[], c: Cuentas, eventos: Franja[], fuentes: Fuente[]): string[] {
  const frases: string[] = [];
  const grave = asuntos.find((a) => a.nivel === 'rojo' || a.nivel === 'naranja')?.titulo;
  if (grave) frases.push(/[?!]$/.test(grave) ? grave : `${grave}.`);
  else if (asuntos.length) frases.push('Nada urgente por ahora.');
  else if (c.abiertas) frases.push(c.enMarcha === c.abiertas ? 'Todo lo de ahora está en marcha.' : 'Estoy pendiente de todo. Nada te necesita ahora.');
  else frases.push('Todo en calma.');
  const [sigue] = eventos.filter((f) => f.inicio > ctx.ahora && f.estado === 'confirmada');
  if (sigue) frases.push(`Lo próximo es «${sigue.titulo}», ${cuando(sigue.inicio, ctx.ahora, zona)}. ${sigue.luces.length ? `Lleva ${sigue.luces.filter((l) => l.estado === 'verificada').length} de ${sigue.luces.length} listas.` : ''}`.trim());
  const mudas = fuentes.filter((f) => f.estado === 'callada').map((f) => f.nombre);
  if (mudas.length) frases.push(`No logro oír a ${new Intl.ListFormat('es').format(mudas)}. Lo que ves de ahí puede estar atrasado.`);
  return frases;
}

/** Las cifras del día dichas en frases, para cuando preguntan cómo va todo. */
function elRepaso(c: Cuentas): string[] {
  return [
    ...(c.hechas ? [`Hoy el equipo ya terminó ${enPalabras(c.hechas, 'tarea', 'tareas')}${c.aTiempo === c.hechas ? ', todas a tiempo' : `, ${c.aTiempo} a tiempo`}.`] : []),
    c.enTurno ? `${c.enTurno === 1 ? 'Hay 1 persona' : `Hay ${c.enTurno} personas`} en turno y ${enPalabras(c.abiertas, 'cosa abierta', 'cosas abiertas')}.` : 'Nadie ha marcado su turno todavía.',
  ];
}

/** Cuántos avisos esperan a esta persona. */
export async function sinLeer(ctx: Ctx): Promise<number> {
  const [{n}] = await ctx.db.select({n: sql<number>`count(*)::int`}).from(avisos).where(and(eq(avisos.empresaId, ctx.empresaId), eq(avisos.usuarioId, ctx.actor.id!), isNull(avisos.leidoEn)));
  return n;
}

/** Cambia cada vez que pasa algo: con esto la pantalla sabe si tiene que actualizarse, sin volver a pedirlo todo. */
export async function marca(ctx: Ctx): Promise<string> {
  const [[b], [f]] = await Promise.all([
    ctx.db.select({id: sql<string>`coalesce(max(${bitacora.id}), 0)::text`}).from(bitacora).where(eq(bitacora.empresaId, ctx.empresaId)),
    ctx.db.select({en: sql<string>`coalesce(extract(epoch from max(${lasFuentes.vistaEn}))::bigint, 0)::text`}).from(lasFuentes).where(eq(lasFuentes.empresaId, ctx.empresaId)),
  ]);
  return `${b.id}.${f.en}`;
}
