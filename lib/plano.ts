// El plano de la casa: dónde queda cada zona. Es un dato de la empresa, así que vive en el servidor (EMPRESA_PLANO) y nunca en el repositorio.
//
//   EMPRESA_PLANO=Terraza = terraza @ 3: 0 10 0 14; Cuartos = cuartos @ 1-2: 0 10 0 14; Recepción = recepcion @ 0: 0 6 7 14
//
// «nombre = tipo @ piso: x desde, x hasta, z desde, z hasta», en metros. La calle queda hacia donde crece z. Un rango de pisos es un bloque.
// Si el nombre es el de un espacio que se reserva, la zona muestra su evento.

export interface ZonaPlano {
  clave: string;
  nombre: string;
  tipo: string;
  /** Primer y último piso. Cero es la planta baja; menos de cero, el subsuelo. */
  piso: number;
  hasta: number;
  x: [number, number];
  z: [number, number];
}

export const llano = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
const claveDe = (s: string) => llano(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const N = String.raw`(-?\d+(?:\.\d+)?)`;
const ZONA = new RegExp(String.raw`^(.+?)\s*=\s*([a-z]+)\s*@\s*(-?\d+)(?:\s*-\s*(\d+))?\s*:\s*${N}\s+${N}\s+${N}\s+${N}$`);

export function leerPlano(texto: string | undefined | null): ZonaPlano[] {
  const zonas = String(texto ?? '').split(';').map((x) => x.trim()).filter(Boolean).map((linea): ZonaPlano => {
    const m = ZONA.exec(linea);
    if (!m) throw new Error(`EMPRESA_PLANO no se entiende: «${linea}»`);
    const [x0, x1, z0, z1] = m.slice(5, 9).map(Number);
    const piso = Number(m[3]);
    const hasta = m[4] === undefined ? piso : Number(m[4]);
    if (x1 <= x0 || z1 <= z0 || hasta < piso) throw new Error(`EMPRESA_PLANO tiene una medida al revés: «${linea}»`);
    return {clave: claveDe(m[1]), nombre: m[1].trim(), tipo: m[2], piso, hasta, x: [x0, x1], z: [z0, z1]};
  });
  if (new Set(zonas.map((z) => z.clave)).size !== zonas.length) throw new Error('EMPRESA_PLANO repite una zona');
  return zonas;
}

/** El plano de esta empresa. Si está mal escrito se avisa en el registro y no hay mapa: una medida no puede dejar a nadie sin la Torre. */
export function planoDeLaCasa(texto = process.env.EMPRESA_PLANO): ZonaPlano[] {
  try { return leerPlano(texto); } catch (e) { console.error(`[plano] ${(e as Error).message}`); return []; }
}

/** En qué piso queda, dicho como lo diría alguien. */
export function pisoEnPalabras({piso, hasta}: Pick<ZonaPlano, 'piso' | 'hasta'>): string {
  if (hasta > piso) return `Pisos ${piso} al ${hasta}`;
  return piso === 0 ? 'Planta baja' : piso === -1 ? 'Subsuelo' : piso < 0 ? `Subsuelo ${-piso}` : `Piso ${piso}`;
}

const cruza = (a: [number, number], b: [number, number], margen = 0) => a[0] < b[1] + margen && b[0] < a[1] + margen;
export const seTocan = (a: ZonaPlano, b: ZonaPlano) => cruza(a.x, b.x, 0.3) && cruza(a.z, b.z, 0.3);
export const seTapan = (a: Pick<ZonaPlano, 'x' | 'z'>, b: Pick<ZonaPlano, 'x' | 'z'>) => cruza(a.x, b.x, -0.3) && cruza(a.z, b.z, -0.3);
