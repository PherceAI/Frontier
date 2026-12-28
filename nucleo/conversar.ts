import {and, asc, eq} from 'drizzle-orm';
import {areas} from '../lib/db/schema.ts';
import {dinero} from '../lib/dinero.ts';
import {aUtc, cuando, faltan, fechaLocal, lapso, saludo, sumarDias} from '../lib/fechas.ts';
import {porCobrar} from './consultas.ts';
import {exigirPerfil, type Ctx} from './ctx.ts';
import {cruzarHistoria, enFrase, media, type Cruce} from './cruces.ts';
import {enNumero} from './en-numero.ts';
import {entender, llano, palabra, type Borrador, type Entendido} from './entender.ts';
import {accionesDe, origenDe, type Fuente} from './fuentes.ts';
import {historia} from './numeros.ts';
import {animoDe, cuantoEspera, parte, type Animo, type Parte} from './parte.ts';
import {nivelOperacion, type Nivel} from './semaforo.ts';

// La Torre contesta. Entiende con reglas (entender.ts) y responde con datos: lo que no sabe, lo dice.
// Pedirle algo no lo hace: devuelve un borrador, o el botón de la aplicación que ya sabe hacerlo, y la persona lo confirma.

export interface Linea {
  texto: string;
  detalle?: string;
  nivel?: Nivel;
  areaClave?: string;
  ruta?: string;
}
export interface Contesta {
  dice: string;
  animo: Animo;
  lineas: Linea[];
  borrador?: Borrador;
  /** Hay más de una persona con ese nombre: que elija. */
  dudas?: string[];
  /** Otra aplicación puede hacerlo ahora mismo (ver mandar.ts). */
  hacer?: {origen: string; acciones: {clave: string; texto: string; explica: string | null}[]};
}

const MAXIMO = 8;
const n = (c: number, uno: string, varios: string) => `${c} ${c === 1 ? uno : varios}`;
const juntar = (x: string[]) => new Intl.ListFormat('es', {type: 'conjunction'}).format(x);
const corto = (nombre: string) => nombre.split(' ')[0];

/** Lo que otra aplicación ya tiene pendiente y sabe recordar, si es de eso de lo que hablan: por la persona, o por las palabras que comparten. */
function loSabeHacer(p: Parte, texto: string, persona: string | null, ignorar: string[]) {
  const t = llano(texto);
  const suyas = [...new Set(t.match(/[a-z0-9]{4,}/g) ?? [])].filter((w) => !ignorar.includes(w));
  const de = p.fuentes.filter((f) => f.estado === 'viva').flatMap((f) => f.pulso!.pendientes.filter((x) => x.acciones.length).map((x) => ({f, x, comunes: suyas.filter((w) => palabra(w).test(llano(x.texto))).length})));
  return de.filter(({x, comunes}) => {
    if (!persona) return comunes > 0;
    const suNombre = palabra(llano(persona));
    return suNombre.test(llano(x.texto)) || (comunes > 0 && x.acciones.some((a) => suNombre.test(llano(a.texto))));
  }).sort((a, b) => b.comunes - a.comunes)[0] ?? null;
}
const DE_RELLENO = ['recuerdale', 'recuerdales', 'recuerda', 'avisale', 'avisales', 'pidele', 'pideles', 'dile', 'diles', 'para', 'todavia', 'hoy', 'falta', 'favor', 'porfa', 'antes', 'sobre', 'registra', 'registro', 'torre'];

export async function conversar(ctx: Ctx, texto: string, {alias = {}, cruces = []}: {alias?: Record<string, string[]>; cruces?: Cruce[]} = {}): Promise<Contesta> {
  exigirPerfil(ctx, 'gerencia', 'dueno');
  const p = await parte(ctx);
  const lasAreas = await ctx.db.select({id: areas.id, clave: areas.clave, nombre: areas.nombre}).from(areas).where(and(eq(areas.empresaId, ctx.empresaId), eq(areas.activa, true))).orderBy(asc(areas.orden));
  const e = entender(texto, {personas: p.personas, areas: lasAreas, alias, fuentes: p.fuentes, ahora: ctx.ahora, zona: p.zona});
  if (e.tipo === 'orden' && e.recuerda && !e.dudas.length) {
    const quien = p.personas.find((x) => x.id === e.borrador.usuarioId);
    const ya = loSabeHacer(p, texto, quien ? corto(quien.nombre) : null, [...DE_RELLENO, ...lasAreas.flatMap((a) => [llano(a.nombre), ...(alias[a.clave] ?? [])])]);
    if (ya) return {dice: `${ya.x.texto}. Lo sé por ${ya.f.nombre}. ¿Lo hago desde allá?`, animo: 'atento', lineas: [], borrador: e.borrador.titulo ? e.borrador : undefined, hacer: {origen: origenDe(ya.f.clave, ya.x.clave), acciones: accionesDe(ya.x)}};
  }
  return contestar(ctx, e, p, lasAreas, cruces);
}

async function contestar(ctx: Ctx, e: Entendido, p: Parte, lasAreas: {id: string; clave: string; nombre: string}[], cruces: Cruce[]): Promise<Contesta> {
  const {ahora} = ctx;
  const area = 'areaId' in e && e.areaId ? p.areas.find((a) => a.clave === lasAreas.find((x) => x.id === e.areaId)!.clave)! : null;
  const di = (dice: string, lineas: Linea[] = [], animo: Animo = animoDe(nivelOperacion(lineas.map((l) => l.nivel ?? 'verde')))): Contesta =>
    ({dice, animo, lineas: lineas.length > MAXIMO ? [...lineas.slice(0, MAXIMO - 1), {texto: `Y ${lineas.length - MAXIMO + 1} más`}] : lineas});
  const deFuente = (f: Fuente): Linea[] => (f.estado !== 'viva' ? [] : f.pulso!.pendientes.map((x) => ({texto: x.texto, detalle: x.monto === undefined ? f.nombre : `${enNumero(x.monto, '$')}, ${f.nombre}`, nivel: x.nivel === 'urgente' ? 'naranja' as const : x.nivel === 'atencion' ? 'amarillo' as const : 'verde' as const})));
  const deLuces = (luces: Parte['areas'][number]['luces']): Linea[] => [...luces].sort((a, b) => a.venceEn.getTime() - b.venceEn.getTime()).map((l) => ({
    texto: l.titulo, areaClave: l.areaClave, nivel: l.nivel,
    detalle: `${l.sinQuien ? 'Nadie puede ahora' : l.quien ? (l.confirmada ? l.quien : `${corto(l.quien)} no confirma`) : 'Sin dueño'}, ${l.venceEn < ahora ? `se atrasó ${faltan(l.venceEn, ahora).replace('hace ', '')}` : `vence ${faltan(l.venceEn, ahora)}`}`,
  }));

  switch (e.tipo) {
    case 'orden': {
      const b = e.borrador;
      const quien = p.personas.find((x) => x.id === b.usuarioId);
      const suya = lasAreas.find((a) => a.id === b.areaId);
      if (!b.titulo) return {...di(`Claro. ¿Qué ${quien ? `hace ${corto(quien.nombre)}` : 'hay que hacer'}?`), borrador: b};
      if (e.dudas.length) return {...di(`Hay ${e.dudas.length} personas con ese nombre: ${juntar(e.dudas)}. ¿A quién?`), borrador: b, dudas: e.dudas};
      const para = quien ? `Se lo encargo a ${quien.nombre}${quien.enTurno ? '' : ', que ahora no está en turno'}` : suya ? `Se lo pido a ${suya.nombre}` : 'Dime a qué área se lo pido';
      return {...di(`${para}. ${b.dijoHora ? `Para ${cuando(b.venceEn, ahora, p.zona)}` : `Pongo ${cuando(b.venceEn, ahora, p.zona)}, cámbialo si quieres`}. ¿Lo envío?`), borrador: b};
    }
    case 'turno': {
      const estan = p.personas.filter((x) => x.enTurno && (!area || x.areas.includes(area.clave)));
      const donde = area ? ` en ${area.nombre}` : '';
      if (!estan.length) return di(`Nadie ha marcado turno${donde}.`, [], area?.luces.length ? 'atento' : 'calma');
      const nombreDe = new Map(p.areas.map((a) => [a.clave, a.nombre]));
      return di(`${n(estan.length, 'persona', 'personas')} en turno${donde}.`, estan.map((x) => ({texto: x.nombre, detalle: `${juntar(x.areas.map((a) => nombreDe.get(a) ?? a))}. ${p.carga.get(x.id) ? `Tiene ${n(p.carga.get(x.id)!, 'cosa', 'cosas')}` : 'Con las manos libres'}`, areaClave: x.areas[0]})), 'calma');
    }
    case 'falta': {
      const luces = area ? area.luces : p.areas.flatMap((a) => a.luces);
      const otras = p.fuentes.filter((f) => !area || f.areaClave === area.clave).flatMap(deFuente).filter((l) => l.nivel !== 'verde');
      const tarde = luces.filter((l) => l.venceEn < ahora).length;
      if (!luces.length && !otras.length) return di(area ? `${area.nombre} está al día.` : 'No hay nada pendiente ahora mismo.');
      return di(`${area ? `${area.nombre} tiene` : 'Hay'} ${n(luces.length, 'cosa abierta', 'cosas abiertas')}${tarde ? `, ${n(tarde, 'atrasada', 'atrasadas')}` : ''}${otras.length ? `. Las otras aplicaciones cuentan ${n(otras.length, 'cosa más', 'cosas más')}` : ''}.`, [...deLuces(luces), ...otras]);
    }
    case 'area': {
      const a = area!;
      const fuente = p.fuentes.find((f) => f.areaClave === a.clave && f.estado === 'viva');
      const tarde = a.luces.filter((l) => l.venceEn < ahora).length;
      return di(`${a.enTurno.length ? `En ${a.nombre} ${a.enTurno.length === 1 ? 'está' : 'están'} ${juntar(a.enTurno)}` : `${a.nombre} no tiene a nadie en turno`}. ${a.luces.length ? `${n(a.luces.length, 'cosa abierta', 'cosas abiertas')}${tarde ? `, ${n(tarde, 'atrasada', 'atrasadas')}` : a.luces.length === 1 ? ', a tiempo' : ', todas a tiempo'}` : 'Sin nada abierto'}.${fuente ? ` ${fuente.pulso!.frase}` : ''}`, [...deLuces(a.luces), ...(fuente ? deFuente(fuente) : [])]);
    }
    case 'fuente': {
      const f = p.fuentes.find((x) => x.clave === e.clave)!;
      if (!f.pulso) return di(f.estado === 'nueva' ? `${f.nombre} todavía no me cuenta cómo va.` : `No logro oír a ${f.nombre}.`, [], 'atento');
      return di(`${f.estado === 'viva' ? '' : `Lo último que supe de ${f.nombre}, ${faltan(f.vistaEn!, ahora)}: `}${f.pulso.frase}`, [...f.pulso.cifras.map((c) => ({texto: c.nombre, detalle: c.valor})), ...deFuente(f)]);
    }
    case 'persona': {
      const u = p.personas.find((x) => x.id === e.usuarioId)!;
      const suyas = p.areas.flatMap((a) => a.luces).filter((l) => l.quien === u.nombre);
      const alla = p.fuentes.filter((f) => f.estado === 'viva').flatMap((f) => f.pulso!.personas.filter((x) => x.id === u.id && x.faltan).map((x): Linea => ({texto: x.texto, detalle: f.nombre})));
      return di(`${u.nombre} ${u.enTurno ? 'está en turno' : 'no está en turno'}. ${suyas.length ? `Tiene ${n(suyas.length, 'cosa', 'cosas')} entre manos` : 'No tiene nada entre manos'}.`, [...deLuces(suyas), ...alla]);
    }
    case 'eventos': {
      const hoy = fechaLocal(ahora, p.zona);
      const desde = aUtc(sumarDias(hoy, e.desde), '00:00', p.zona)!;
      const hasta = aUtc(sumarDias(hoy, e.desde + e.dias), '00:00', p.zona)!;
      const vienen = p.eventos.filter((f) => f.fin > (e.desde ? desde : ahora) && f.inicio < hasta);
      const lapsoDicho = e.dias === 1 ? (e.desde === 2 ? 'pasado mañana' : e.desde ? 'mañana' : 'hoy') : e.dias === 7 ? 'en los próximos 7 días' : 'en los próximos 31 días';
      if (!vienen.length) return di(`No hay nada en el cuaderno ${lapsoDicho}.`);
      return di(`${vienen.length === 1 ? 'Hay 1 reserva' : `Hay ${vienen.length} reservas`} ${lapsoDicho}.`, vienen.map((f) => ({
        texto: f.titulo, nivel: f.nivel, ruta: `/panel/eventos/${f.id}`,
        detalle: `${lapso(f.inicio, f.fin, ahora, p.zona)}. ${f.estado === 'tentativa' ? 'Sin confirmar' : f.luces.length ? `${f.luces.filter((l) => l.estado === 'verificada').length} de ${f.luces.length} listas` : 'Confirmado'}`,
      })));
    }
    case 'numeros': {
      const h = await historia(ctx);
      const deQuien = p.fuentes.filter((f) => !area || f.areaClave === area.clave);
      const vistos = cruzarHistoria(h, cruces.filter((c) => !area || c.area === area.clave));
      const nuevo = vistos.filter((x) => x.estado === 'distinto');
      const enLinea = (x: (typeof vistos)[number]): Linea => ({texto: x.titulo, detalle: x.dice, nivel: x.bueno === true ? 'verde' : 'amarillo', ruta: `/torre/numeros#${x.clave}`});
      if (!area) return di(nuevo.length ? `Al juntar los números de todas las aplicaciones veo ${n(nuevo.length, 'cosa', 'cosas')} que vale la pena mirar.` : vistos.some((x) => x.estado === 'igual') ? 'Junté los números de todas las aplicaciones y todo va como siempre.' : 'Todavía estoy juntando días para poder comparar. Lo que ya tengo está en «Números».', [...nuevo.map(enLinea), {texto: 'Ver todos los números', ruta: '/torre/numeros'}], nuevo.some((x) => x.bueno === false) ? 'atento' : 'calma');
      const ayer = sumarDias(h.hoy, -1);
      const lineas = h.series.filter((s) => deQuien.some((f) => f.clave === s.fuente)).flatMap((s): Linea[] => {
        const de = (desde: number, hasta: number) => [...s.dias].filter(([d]) => d >= sumarDias(h.hoy, -desde) && d < sumarDias(h.hoy, -hasta)).map(([, v]) => v);
        const siempre = de(35, 7);
        const ahoraVa = e.ayer ? s.dias.get(ayer) : de(7, 0).length ? media(de(7, 0)) : undefined;
        return ahoraVa === undefined ? [] : [{texto: s.nombre, detalle: `${enNumero(ahoraVa, s.unidad)}${e.ayer ? '' : ' al día'}${siempre.length ? `. Lo de siempre, ${enNumero(media(siempre), s.unidad === '$' ? '$' : null)}` : ''}`, ruta: '/torre/numeros'}];
      });
      if (!lineas.length) return di(`${area.nombre} todavía no me cuenta sus números${e.ayer ? ' de ayer' : ''}.`);
      return di(`${e.ayer ? `Ayer en ${area.nombre}` : `${area.nombre}, en los últimos 7 días`}${nuevo[0] ? `. Me fijo en esto. ${enFrase(nuevo[0])}` : '.'}`, lineas, nuevo.some((x) => x.bueno === false) ? 'atento' : 'calma');
    }
    case 'dinero': {
      // Lo que cada aplicación marcó como dinero. Aquí no se suma nada: cada cifra es de quien la cuenta.
      const cuentan = p.fuentes.filter((f) => f.estado === 'viva' && (!area || f.areaClave === area.clave));
      const cifras = cuentan.flatMap((f) => f.pulso!.cifras.filter((c) => c.dinero).map((c) => ({...c, app: f.nombre})));
      if (!cifras.length) return di(area ? `${area.nombre} no me cuenta de dinero.` : 'Ninguna aplicación me cuenta de dinero ahora mismo.');
      const deuda = e.debe && cifras.find((c) => /deb|deud/.test(llano(c.nombre)));
      const conMonto = cuentan.flatMap((f) => deFuente({...f, pulso: {...f.pulso!, pendientes: f.pulso!.pendientes.filter((x) => x.monto !== undefined)}}));
      return di(deuda ? `${deuda.nombre}: ${deuda.valor}, según ${deuda.app}.` : 'Esto es lo que sé de dinero.', [...cifras.filter((c) => c !== deuda).map((c) => ({texto: c.nombre, detalle: `${c.valor}, ${c.app}`})), ...conMonto]);
    }
    case 'cobro': {
      const filas = await porCobrar(ctx);
      if (!filas.length) return di('Nadie debe nada.');
      return di(`Faltan ${dinero(filas.reduce((s, f) => s + f.saldoCentavos, 0))} por cobrar, de ${n(filas.length, 'reserva', 'reservas')}.`, filas.map((f) => ({texto: f.cliente, detalle: `${dinero(f.saldoCentavos)}, «${f.titulo}»`, ruta: `/panel/eventos/${f.id}`, nivel: f.fin < ahora ? 'amarillo' as const : 'verde' as const})));
    }
    case 'resumen': return di([...cuantoEspera(p.asuntos), ...p.dice, ...p.repaso].join(' '), p.asuntos.map((a) => ({texto: a.titulo, detalle: a.porque, nivel: a.nivel, areaClave: a.areaClave ?? undefined, ruta: a.operacionId && !a.suelta ? `/panel/eventos/${a.operacionId}` : undefined})), p.animo);
    case 'saludo': return di(`${saludo(ahora, p.zona)}, ${corto(ctx.actor.nombre)}. ${p.asuntos.length ? `Tengo ${n(p.asuntos.length, 'cosa', 'cosas')} para ti` : 'Todo marcha bien'}. ¿Qué necesitas?`, [], p.animo);
    case 'gracias': return di('Con gusto. Sigo pendiente.');
    case 'puede': return di('Pregúntame por una persona, un área, los eventos, los números o lo que falta. Y pídeme que encargue o recuerde algo: yo aviso, insisto y te digo cuando esté.', [
      {texto: '¿Quién está en turno?'}, {texto: '¿Qué falta en Limpieza?'}, {texto: '¿Qué notas en los números?'}, {texto: '¿Cómo va todo?'},
    ]);
    default: return di('Eso todavía no lo entiendo. Prueba con una persona, un área, «qué falta» o «encárgale a…».', [], 'calma');
  }
}
