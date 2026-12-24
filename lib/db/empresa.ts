import {instalarRubro} from '../../nucleo/instalar.ts';
import {RUBROS} from '../../rubros/index.ts';
import type {Rubro} from '../../rubros/tipos.ts';
import type {Db} from './index.ts';
import {empresas} from './schema.ts';

// La empresa de verdad, creada una sola vez con lo que digan las variables del servidor. El repositorio es público: aquí no va ningún dato real.
//
//   EMPRESA_NOMBRE=…    obligatorio; sin él no se crea nada
//   EMPRESA_RUBRO=…     «hotel-eventos» si falta
//   EMPRESA_RECURSOS=…  los espacios, con su capacidad: «Salón Uno: 80; Salón Dos: 120; Patio». Después se cambian en Espacios
//   EMPRESA_AREAS=…     qué áreas del rubro existen: «recepcion, cocina, bodega». Todas si falta.
//                       A la que no existe se le dice quién hace lo suyo: «audio>mantenimiento»

const partes = (s: string | undefined, separador: string) => String(s ?? '').split(separador).map((x) => x.trim()).filter(Boolean);

export function leerRecursos(texto: string | undefined, tipo: string): Rubro['recursos'] {
  return partes(texto, ';').map((x) => {
    const m = /^(.+?)(?::\s*(\d{1,6}))?$/.exec(x)!;
    if (m[1].includes(':') || m[2] === '0') throw new Error(`EMPRESA_RECURSOS no se entiende: «${x}»`);
    return {tipo, nombre: m[1].trim(), ...(m[2] && {capacidad: Number(m[2])})};
  });
}

/** Deja solo las áreas que existen y pasa a otra las tareas de las que no. */
export function conSusAreas(r: Rubro, texto: string | undefined): Rubro {
  const lista = partes(texto, ',');
  if (!lista.length) return r;
  const van = new Set(lista.filter((x) => !x.includes('>')));
  const cambio = new Map(lista.filter((x) => x.includes('>')).map((x) => x.split('>').map((y) => y.trim()) as [string, string]));
  const existe = (c: string) => r.areas.some((a) => a.clave === c);
  for (const c of [...van, ...cambio.keys()]) if (!existe(c)) throw new Error(`EMPRESA_AREAS: el área «${c}» no existe`);
  for (const [de, a] of cambio) if (van.has(de) || !van.has(a)) throw new Error(`EMPRESA_AREAS no se entiende: «${de}>${a}»`);
  const pasar = (c: string) => {
    const a = van.has(c) ? c : cambio.get(c);
    if (!a) throw new Error(`EMPRESA_AREAS: falta decir quién hace lo de «${c}»`);
    return a;
  };
  return {
    ...r, areas: r.areas.filter((a) => van.has(a.clave)),
    reglas: r.reglas.map((x) => ({...x, tareas: x.tareas.map((t) => ({...t, area: pasar(t.area)}))})),
  };
}

export async function instalarEmpresa(db: Db, v: Record<string, string | undefined> = process.env): Promise<string | null> {
  const nombre = String(v.EMPRESA_NOMBRE ?? '').trim();
  if (!nombre || (await db.select().from(empresas).limit(1)).length) return null;
  const rubro = RUBROS[v.EMPRESA_RUBRO || 'hotel-eventos'];
  if (!rubro) throw new Error(`EMPRESA_RUBRO no existe: ${v.EMPRESA_RUBRO}`);
  const codigo = nombre.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]/g, '') || 'empresa';
  const id = await instalarRubro(db, {...conSusAreas(rubro, v.EMPRESA_AREAS), recursos: leerRecursos(v.EMPRESA_RECURSOS, rubro.vocabulario.recurso.toLowerCase())}, {codigo, nombre});
  console.log('[empresa] instalada');
  return id;
}
