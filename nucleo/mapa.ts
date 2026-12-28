import {and, asc, eq, inArray, like} from 'drizzle-orm';
import {operaciones, operacionVersiones, recursos} from '../lib/db/schema.ts';
import {cuando} from '../lib/fechas.ts';
import {llano, pisoEnPalabras, type ZonaPlano} from '../lib/plano.ts';
import type {EnElMapa} from '../rubros/tipos.ts';
import type {Luz} from './consultas.ts';
import type {Ctx} from './ctx.ts';
import type {Asunto, Parte} from './parte.ts';
import {NIVELES, type Nivel} from './semaforo.ts';

// La casa por dentro: el parte de la Torre, puesto en su lugar. Solo lee, y no inventa: una cosa aparece en su zona porque su tarea está hecha,
// y a una persona se la ubica por la tarea que tiene, no porque se sepa por dónde camina.

const HORA = 3_600_000;
/** Con cuánta anticipación un salón deja de verse libre y empieza a llenarse. Es cuando se activan las primeras tareas. */
const MONTAJE_H = 72;
const ORIGEN = 'zona:';

/** Lleno está hecho y vacío falta. Lo que falta puede venir en camino, no tener a nadie, o no tocar todavía. */
export type EstadoCosa = 'listo' | 'camino' | 'falta' | 'luego';

export interface Cosa {
  tareaId: string;
  /** Lo que se dibuja en el salón. Vacío: es trabajo que se hace, no algo que se ve. */
  objeto: string | null;
  nombre: string;
  titulo: string;
  areaClave: string;
  estado: EstadoCosa;
  /** Quién la lleva o por qué falta: «Con Marta», «Faltan 4 sillas». */
  dice: string;
  quien: string | null;
  /** De qué evento es, cuando se mira desde el área que la hace. */
  para: string | null;
  hay: number | null;
  de: number | null;
}

export interface Presente {id: string; nombre: string; /** Lo que tiene entre manos. */ hace: string | null; tareaId: string | null}

export interface EventoEnZona {id: string; titulo: string; cuando: string; cantidad: number; montaje: string; lazo: string | null; hechas: number; total: number}

export interface ZonaViva extends ZonaPlano {
  lugar: string;
  capacidad: number | null;
  /** Se reserva para eventos. */
  salon: boolean;
  /** A qué área le toca lo que se pida aquí, si es de una sola. */
  areaId: string | null;
  nivel: Nivel | null;
  /** Lo más importante, en tres o cuatro palabras. */
  dice: string;
  evento: EventoEnZona | null;
  /** El siguiente, si todavía no se monta. */
  proximo: string | null;
  cosas: Cosa[];
  gente: Presente[];
  asuntos: Asunto[];
  cifras: {nombre: string; valor: string}[];
}

const corto = (n: string) => n.split(' ')[0];

export function enCosa(l: Luz, ahora: Date, zona: string, objetos: EnElMapa['objetos']): Cosa {
  const o = objetos[l.clave];
  const base = {tareaId: l.id, objeto: o?.objeto ?? null, nombre: o?.nombre ?? l.titulo, titulo: l.titulo, areaClave: l.areaClave, quien: l.quien, para: null as string | null, hay: l.contada, de: l.requerida};
  const es = (estado: EstadoCosa, dice: string): Cosa => ({...base, estado, dice});
  if (l.estado === 'verificada') return es('listo', l.quien ? `Lo dejó ${corto(l.quien)}` : 'Listo');
  if (l.estado === 'bloqueada') return es('falta', l.motivo ?? 'Pide ayuda');
  if (l.activaEn > ahora) return es('luego', `Toca ${cuando(l.activaEn, ahora, zona)}`);
  if (l.venceEn < ahora) return es('falta', l.quien ? `Atrasado, con ${corto(l.quien)}` : 'Atrasado y sin nadie');
  if (l.quien && l.confirmada) return es('camino', `Con ${corto(l.quien)}`);
  if (l.quien) return es(l.callada ? 'falta' : 'camino', l.callada ? `${corto(l.quien)} no contesta` : `Se le pidió a ${corto(l.quien)}`);
  return es('falta', 'Nadie lo ha tomado');
}

const ORDEN: EstadoCosa[] = ['falta', 'camino', 'luego', 'listo'];
const peor = (niveles: Nivel[]): Nivel | null => (niveles.length ? NIVELES[Math.max(...niveles.map((n) => NIVELES.indexOf(n)))] : null);

/** El origen con el que una orden recuerda en qué zona se pidió. Lleva algo al azar: en una misma zona se pueden pedir varias. */
export const origenDeZona = (clave: string, azar: string) => `${ORIGEN}${clave}:${azar}`;

export async function casa(ctx: Ctx, p: Parte, plano: ZonaPlano[], como: EnElMapa): Promise<{zonas: ZonaViva[]; /** En turno, pero su trabajo no tiene un lugar en el plano. */ fuera: Presente[]}> {
  const {ahora, zona: hora} = p;
  const [espacios, versiones, pedidas] = await Promise.all([
    ctx.db.select().from(recursos).where(and(eq(recursos.empresaId, ctx.empresaId), eq(recursos.activo, true))).orderBy(asc(recursos.orden)),
    p.eventos.length
      ? ctx.db.select({id: operaciones.id, datos: operacionVersiones.datos}).from(operaciones)
        .innerJoin(operacionVersiones, and(eq(operacionVersiones.operacionId, operaciones.id), eq(operacionVersiones.version, operaciones.versionActual))).where(inArray(operaciones.id, p.eventos.map((f) => f.id)))
      : [],
    p.ordenes.length ? ctx.db.select({id: operaciones.id, origen: operaciones.origen}).from(operaciones).where(and(eq(operaciones.empresaId, ctx.empresaId), like(operaciones.origen, `${ORIGEN}%`), inArray(operaciones.id, p.ordenes.map((f) => f.id)))) : [],
  ]);
  const datosDe = new Map(versiones.map((v) => [v.id, v.datos]));
  const zonaDeOrden = new Map(pedidas.map((o) => [o.id, o.origen!.split(':')[1]]));

  /** La zona y su espacio se unen por el nombre: «Balcón Andino» es «Salón Balcón Andino». */
  const espacioDe = (z: ZonaPlano) => {
    const n = llano(z.nombre);
    return espacios.find((r) => llano(r.nombre) === n) ?? espacios.find((r) => llano(r.nombre).includes(n) || n.includes(llano(r.nombre))) ?? null;
  };
  /** Dos zonas pueden ser la misma área, como una bodega de dos pisos: la gente se pone en la primera. */
  const deArea = new Map<string, string>();
  for (const z of plano) for (const a of como.areas[z.tipo] ?? []) if (!deArea.has(a)) deArea.set(a, z.clave);

  const enZona = new Map<string, Presente[]>();
  const fuera: Presente[] = [];
  const espaciosDe = new Map(plano.map((z) => [z.clave, espacioDe(z)]));
  const zonaDeEspacio = (nombres: string[]) => plano.find((z) => nombres.includes(espaciosDe.get(z.clave)?.nombre ?? ''))?.clave;
  const enCurso = [...p.eventos, ...p.ordenes].flatMap((f) => f.luces.map((l) => ({f, l}))).filter(({l}) => l.quien && l.confirmada && l.estado !== 'verificada' && l.activaEn <= ahora).sort((a, b) => +a.l.venceEn - +b.l.venceEn);
  for (const x of p.personas) {
    if (!x.enTurno) continue;
    const suya = enCurso.find(({l}) => l.quien === x.nombre);
    const donde = (suya && (zonaDeOrden.get(suya.f.id) ?? deArea.get(suya.l.areaClave) ?? zonaDeEspacio(suya.f.recursos))) || x.areas.map((a) => deArea.get(a)).find(Boolean);
    const quien = {id: x.id, nombre: x.nombre, hace: suya?.l.titulo ?? null, tareaId: suya?.l.id ?? null};
    if (donde) enZona.set(donde, [...(enZona.get(donde) ?? []), quien]);
    else fuera.push(quien);
  }

  const eventoDe = new Map(p.eventos.flatMap((f) => f.luces.map((l) => [l.id, f.titulo] as const)));
  const zonas = plano.map((z): ZonaViva => {
    const espacio = espaciosDe.get(z.clave)!;
    const areas = como.areas[z.tipo] ?? [];
    /** Las que se atienden aquí. En la segunda planta de una misma área no se repite lo de la primera. */
    const suyas = areas.filter((a) => deArea.get(a) === z.clave);
    const suyos = espacio ? p.eventos.filter((f) => f.recursos.includes(espacio.nombre) && f.fin > ahora) : [];
    const [f] = suyos;
    const seMonta = f && f.inicio.getTime() - ahora.getTime() <= MONTAJE_H * HORA;
    const pedidasAqui = p.ordenes.filter((o) => zonaDeOrden.get(o.id) === z.clave).flatMap((o) => o.luces);
    const deLaCasa = p.areas.filter((a) => suyas.includes(a.clave)).flatMap((a) => a.luces);
    const luces = [...new Map([...(seMonta ? f.luces : []), ...pedidasAqui, ...deLaCasa].map((l) => [l.id, l])).values()];
    const cosas = luces.map((l) => ({...enCosa(l, ahora, hora, como.objetos), para: seMonta && f.luces.includes(l) ? null : eventoDe.get(l.id) ?? null})).sort((a, b) => ORDEN.indexOf(a.estado) - ORDEN.indexOf(b.estado));
    const ids = new Set(luces.map((l) => l.id));
    const asuntos = p.asuntos.filter((a) => a.tareaIds.some((t) => ids.has(t)) || (a.tipo === 'fuente' && a.areaClave !== null && suyas.includes(a.areaClave)) || (seMonta && a.operacionId === f.id));
    const d = seMonta ? datosDe.get(f.id) : undefined;
    const color = d?.detalles?.find((x) => llano(x.nombre) === llano(como.lazos.detalle))?.valor;
    const evento: EventoEnZona | null = seMonta ? {
      id: f.id, titulo: f.titulo, cuando: cuando(f.inicio, ahora, hora), cantidad: f.cantidad, montaje: como.montajes[d?.montaje ?? ''] ?? 'redondas', lazo: (color && como.lazos.colores[color]) || null,
      hechas: f.luces.filter((l) => l.estado === 'verificada').length, total: f.luces.length,
    } : null;
    const abiertas = cosas.filter((c) => c.estado !== 'listo' && c.estado !== 'luego').length;
    const nivel = asuntos.length ? peor(asuntos.map((a) => a.nivel)) : abiertas || evento ? 'verde' : null;
    // Afuera se cuenta lo mismo que adentro se ve en rojo.
    const rojas = cosas.filter((c) => c.estado === 'falta').length + asuntos.filter((a) => !a.tareaIds.some((t) => ids.has(t))).length;
    const dice = asuntos.length ? `${Math.max(rojas, asuntos.length)} por resolver` : evento ? (evento.hechas === evento.total && evento.total ? 'Todo listo' : `${evento.hechas} de ${evento.total} listo`) : abiertas ? `${abiertas} en curso` : espacio ? 'Libre' : 'Al día';
    const areaId = areas.length ? p.areas.find((a) => a.clave === areas[0])?.id ?? null : null;
    return {
      ...z, lugar: pisoEnPalabras(z), capacidad: espacio?.capacidad ?? null, salon: Boolean(espacio), areaId, nivel, dice, evento, proximo: f && !seMonta ? `${f.titulo}, ${cuando(f.inicio, ahora, hora)}` : null,
      cosas, gente: enZona.get(z.clave) ?? [], asuntos,
      // El dinero no entra al mapa: una pantalla que se muestra a cualquiera no es su sitio.
      cifras: suyas.length ? p.fuentes.filter((x) => x.estado === 'viva' && x.areaClave && suyas.includes(x.areaClave)).flatMap((x) => x.pulso!.cifras.filter((c) => !c.dinero).map(({nombre, valor}) => ({nombre, valor}))) : [],
    };
  });
  return {zonas, fuera};
}
