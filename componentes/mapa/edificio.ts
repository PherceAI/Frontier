import {IcosahedronGeometry, type Group} from 'three';
import {seTapan, seTocan, type ZonaPlano} from '@/lib/plano.ts';
import {Obra, type Material, type Taller} from './taller.ts';

// El edificio sale del plano: sus pisos, dónde queda cada uno con la casa abierta o cerrada, sus paredes y su fachada.

export const ALTO = 2.3;
const PLANTA_BAJA = 3.7;
const PISO = 2.8;
/** Alto de cada piso de habitaciones con la casa abierta: apretados, que ocupen poco. */
const APRETADO = 0.86;

export interface Nivel {
  zonas: ZonaPlano[];
  x: [number, number];
  z: [number, number];
  piso: number;
  hasta: number;
  /** Altura del suelo con la casa abierta y con la casa cerrada. */
  abierto: number;
  cerrado: number;
  /** Cuántos pisos iguales tiene debajo del que se ve abierto. */
  bloque: number;
}

const alturaReal = (piso: number) => (piso <= 0 ? piso * PLANTA_BAJA : PLANTA_BAJA + (piso - 1) * PISO);

/** Junta en un nivel las zonas del mismo piso que se tocan y los separa lo justo para que se vea cada suelo. */
export function niveles(plano: ZonaPlano[]): Nivel[] {
  const pendientes = [...plano];
  const lista: Nivel[] = [];
  while (pendientes.length) {
    const zonas = [pendientes.shift()!];
    for (let i = 0; i < zonas.length; i++) for (let k = pendientes.length - 1; k >= 0; k--) if (pendientes[k].piso === zonas[i].piso && pendientes[k].hasta === zonas[i].hasta && seTocan(zonas[i], pendientes[k])) zonas.push(...pendientes.splice(k, 1));
    lista.push({
      zonas, piso: zonas[0].piso, hasta: zonas[0].hasta, bloque: zonas[0].hasta - zonas[0].piso, abierto: 0, cerrado: alturaReal(zonas[0].hasta),
      x: [Math.min(...zonas.map((z) => z.x[0])), Math.max(...zonas.map((z) => z.x[1]))], z: [Math.min(...zonas.map((z) => z.z[0])), Math.max(...zonas.map((z) => z.z[1]))],
    });
  }
  const aire = (n: Nivel) => 1.4 + 0.33 * (n.z[1] - n.z[0]);
  lista.sort((a, b) => a.piso - b.piso);
  for (const n of lista.filter((x) => x.piso >= 0)) {
    const abajo = lista.filter((m) => m !== n && m.piso >= 0 && m.piso < n.piso && seTapan(m, n));
    if (abajo.length) n.abierto = Math.max(...abajo.map((m) => m.abierto + ALTO + aire(n))) + n.bloque * APRETADO;
  }
  for (const n of lista.filter((x) => x.piso < 0).reverse()) {
    const arriba = lista.filter((m) => m.piso > n.piso && m.piso <= 0 && seTapan(m, n));
    n.abierto = Math.min(0, ...arriba.map((m) => m.abierto)) - ALTO - aire(n) * 1.7;
  }
  return lista;
}

/** La losa, las paredes y los filos dorados de un nivel. El origen es el centro de su suelo. */
export function armazon(t: Taller, n: Nivel): Group {
  const o = new Obra(t);
  const [cx, cz] = [(n.x[0] + n.x[1]) / 2, (n.z[0] + n.z[1]) / 2];
  for (const z of n.zonas) {
    const [w, d, x, zz] = [z.x[1] - z.x[0], z.z[1] - z.z[0], (z.x[0] + z.x[1]) / 2 - cx, (z.z[0] + z.z[1]) / 2 - cz];
    o.caja('losa', w + 0.6, 0.42, d + 0.6, x, -0.43, zz);
    o.caja('acento', w + 0.66, 0.09, d + 0.66, x, -0.27, zz);
    if (z.tipo === 'terraza') {
      for (const [a, b, px, pz] of [[w, 0.05, x, zz - d / 2], [w, 0.05, x, zz + d / 2], [0.05, d, x - w / 2, zz], [0.05, d, x + w / 2, zz]]) { o.caja('cristal', a, 0.95, b, px, 0, pz); o.caja('ladrillo', a + 0.05, 0.08, b + 0.05, px, 0.95, pz); }
      continue;
    }
    const junto = (lado: 'x' | 'z', en: number, otro: 'x' | 'z') => n.zonas.some((m) => m !== z && [m[lado][0], m[lado][1]].some((v) => Math.abs(v - en) < 0.3) && m[otro][0] < z[otro][1] - 0.3 && z[otro][0] < m[otro][1] - 0.3);
    // Atrás y a la izquierda la pared va entera; entre dos zonas, a media altura; adelante, solo el borde.
    const alto = (vecino: boolean, fondo: boolean) => (vecino ? (fondo ? 0.95 : 0) : fondo ? ALTO : 0.28);
    const pared = (a: number, b: number, h: number, px: number, pz: number) => { if (!h) return; o.caja('muro', a, h, b, px, 0, pz); if (h > 0.9) o.caja(h === ALTO ? 'losa' : 'acento', a, 0.035, b, px, h, pz); };
    pared(w + 0.18, 0.16, alto(junto('z', z.z[0], 'x'), true), x, zz - d / 2);
    pared(0.16, d, alto(junto('x', z.x[0], 'z'), true), x - w / 2, zz);
    pared(w + 0.18, 0.16, alto(junto('z', z.z[1], 'x'), false), x, zz + d / 2);
    pared(0.16, d, alto(junto('x', z.x[1], 'z'), false), x + w / 2, zz);
    if (z.piso > 0 && z.tipo === 'salon') {
      // Un salón en lo alto tiene ventanales en vez de pared.
      for (let i = 1; i < Math.round(w / 1.6); i++) o.caja('marco', 0.05, 1.35, 0.18, x - w / 2 + i * (w / Math.round(w / 1.6)), 0.6, zz - d / 2);
      o.caja('oscuro', w - 0.2, 1.35, 0.165, x, 0.6, zz - d / 2);
      for (let i = 1; i < Math.round(d / 1.6); i++) o.caja('marco', 0.18, 1.35, 0.05, x - w / 2, 0.6, zz - d / 2 + i * (d / Math.round(d / 1.6)));
      o.caja('oscuro', 0.165, 1.35, d - 0.2, x - w / 2, 0.6, zz);
    }
  }
  return o.terminar();
}

/** El filo que señala en qué zona estás, cuando su piso tiene varias. */
export function filo(t: Taller, z: ZonaPlano): Group {
  const o = new Obra(t);
  const [w, d] = [z.x[1] - z.x[0] - 0.34, z.z[1] - z.z[0] - 0.34];
  for (const k of [-1, 1]) { o.caja('acento', w, 0.03, 0.07, 0, 0.012, (k * d) / 2); o.caja('acento', 0.07, 0.03, d, (k * w) / 2, 0.012, 0); }
  return o.terminar();
}

/** Los pisos iguales que quedan debajo del que se ve abierto. Crecen hacia abajo desde cero; al cerrar la casa se estiran a su alto real. */
export function bloque(t: Taller, n: Nivel): Group {
  const o = new Obra(t);
  const [w, d] = [n.x[1] - n.x[0], n.z[1] - n.z[0]];
  for (let i = 0; i < n.bloque; i++) {
    const y = -0.42 - (i + 1) * APRETADO;
    o.caja('oscuro', w - 0.25, APRETADO, d - 0.25, 0, y, 0);
    o.caja('muro', w + 0.15, APRETADO * 0.58, d + 0.15, 0, y, 0);
    o.caja('acento', w + 0.17, 0.025, d + 0.17, 0, y, 0);
  }
  return o.terminar();
}
export const ESTIRADO = PISO / APRETADO;

/** Una cara de la fachada: ventanas con su marco, entre pilares. */
function cara(o: Obra, largo: number, y: number, pisos: number, vitrina: boolean) {
  const modulos = Math.max(1, Math.round(largo / (vitrina ? 2.6 : 2.2)));
  const m = largo / modulos;
  for (let p = 0; p < pisos; p++) {
    const y0 = y + p * PISO;
    for (let i = 0; i < modulos; i++) {
      const x = -largo / 2 + (i + 0.5) * m;
      const [a, h, dy] = vitrina ? [m - 0.3, 2.7, 0.25] : [m - 0.24, 1.5, 1.1];
      if (!vitrina) o.caja('panel', m - 0.24, 0.84, 0.12, x, y0 + 0.24, 0.02);
      o.caja('vidrio', a, h, 0.05, x, y0 + dy, 0);
      for (const k of [-0.5, 0, 0.5]) o.caja('marco', 0.05, h, 0.1, x + k * a, y0 + dy, 0.03);
      for (const k of [0, 1]) o.caja('marco', a, 0.05, 0.1, x, y0 + dy + k * (h - 0.05), 0.03);
    }
    if (!vitrina) o.caja('muro', largo + 0.1, 0.22, 0.3, 0, y0, 0.02);
  }
  const alto = vitrina ? PLANTA_BAJA : pisos * PISO;
  for (let i = 0; i <= modulos; i++) o.caja('muro', 0.24, alto, 0.24, -largo / 2 + i * m, y, 0.02);
}

export interface Fachada {grupo: Group; alto: number}

export function fachada(t: Taller, lista: Nivel[], nombre: string): Fachada {
  const o = new Obra(t, 'fachada');
  let cima = 0;
  const deArriba = lista.filter((n) => n.piso >= 0 && n.zonas[0].tipo !== 'terraza');
  for (const n of deArriba) {
    const [w, d, x, z] = [n.x[1] - n.x[0], n.z[1] - n.z[0], (n.x[0] + n.x[1]) / 2, (n.z[0] + n.z[1]) / 2];
    const y = alturaReal(n.piso);
    const pisos = n.hasta - n.piso + 1;
    const h = n.piso === 0 ? PLANTA_BAJA : pisos * PISO;
    o.caja('nucleo', w - 0.3, h, d - 0.3, x, y, z);
    for (const [l, px, pz, ry] of [[w, x, z + d / 2, 0], [w, x, z - d / 2, Math.PI], [d, x + w / 2, z, Math.PI / 2], [d, x - w / 2, z, -Math.PI / 2]]) o.en(px, 0, pz, ry, () => cara(o, l, y, pisos, n.piso === 0));
    o.caja('muro', w + 0.5, 0.35, d + 0.5, x, y + h - 0.1, z);
    cima = Math.max(cima, y + h);
    // Si nada lo cubre, tiene su cubierta con los equipos.
    const encima = lista.filter((m) => m.piso > n.piso && seTapan(m, n));
    const libre: [number, number] = encima.length ? [Math.max(...encima.map((m) => m.x[1])), n.x[1]] : n.x;
    if (libre[1] - libre[0] > 3) {
      const [lw, lx] = [libre[1] - libre[0], (libre[0] + libre[1]) / 2];
      o.caja('techo', lw - 0.5, 0.06, d - 0.2, lx + (encima.length ? 0.2 : 0), y + h + 0.25, z);
      o.caja('acento', w + 0.56, 0.16, d + 0.56, x, y + h - 0.02, z);
      for (let i = 0; i < 3; i++) o.en(lx + ((i - 1) * lw) / 3.2, y + h + 0.3, z + (i % 2 ? 2 : -2.2), 0, () => { o.suave('muro', 1.5, 0.9, 1.5, 0, 0, 0, {}, 0.06); o.tubo('marco', 0.5, 0.06, 0, 0.9, 0, 0.5, 26); });
    }
  }
  const alta = deArriba.reduce((a, b) => (b.hasta > a.hasta ? b : a), deArriba[0]);
  if (alta && alta.hasta > 2) {
    const [w, d, x, z] = [alta.x[1] - alta.x[0], alta.z[1] - alta.z[0], (alta.x[0] + alta.x[1]) / 2, (alta.z[0] + alta.z[1]) / 2];
    o.caja('acento', w + 0.9, 1.5, d + 0.9, x, cima - 1.52, z);
    o.letrero(nombre, w * 0.86, 1.3, '#241c0b', x, cima - 0.78, z + d / 2 + 0.47);
    o.letrero(nombre, d * 0.62, 1.4, '#241c0b', x + w / 2 + 0.47, cima - 0.78, z, Math.PI / 2);
  }
  // La marquesina de la entrada
  const entrada = lista.flatMap((n) => n.zonas).find((z) => z.tipo === 'recepcion');
  if (entrada) {
    const [x, z, w] = [(entrada.x[0] + entrada.x[1]) / 2, entrada.z[1], Math.min(5.2, entrada.x[1] - entrada.x[0])];
    o.caja('techo', w, 0.24, 2.9, x, 3.1, z + 1.6);
    o.caja('acento', w + 0.06, 0.07, 2.96, x, 3.06, z + 1.6);
    for (const k of [-1, 1]) o.caja('marco', 0.12, 3.1, 0.12, x + k * (w / 2 - 0.3), 0, z + 2.8);
    o.caja('techo', w, 0.7, 0.12, x, 3.3, z + 3.02);
    o.letrero(nombre, w * 0.86, 0.62, '#e9b04a', x, 3.66, z + 3.1);
    for (let i = 0; i < 9; i++) for (const s of [-1, 1]) o.caja('celosia', 0.08, 0.95, 0.08, x + (i / 8 - 0.5) * (w - 0.7), 3.36, z + 0.2, {rz: s * 0.6});
  }
  return {grupo: o.terminar(), alto: cima};
}

/** La calle y las casas de alrededor. Son de adorno, así que van en gris y no cambian nunca. */
export function calle(t: Taller, lista: Nivel[]): Group {
  const o = new Obra(t, 'fachada');
  const x0 = Math.min(...lista.map((n) => n.x[0]));
  const x1 = Math.max(...lista.map((n) => n.x[1]));
  const z0 = Math.min(...lista.map((n) => n.z[0]));
  const z1 = Math.max(...lista.map((n) => n.z[1]));
  const [cx, cz] = [(x0 + x1) / 2, (z0 + z1) / 2];
  const [v1, v2, v3] = [z1 + 9.3, z1 + 16, z1 + 22.8];
  o.caja('suelo', 280, 0.2, 280, cx, -0.62, cz);
  o.caja('vereda', x1 - x0 + 15, 0.24, z1 - z0 + 11, cx, -0.44, cz);
  for (const z of [v1, v3]) o.caja('calle', 280, 0.02, 9, cx, -0.42, z);
  o.caja('verde', 280, 0.22, 3.2, cx, -0.44, v2);
  const [ca, cb] = [x1 + 13, x0 - 14];
  for (const x of [ca, cb]) o.caja('calle', 8, 0.021, 280, x, -0.42, cz);
  for (let x = cx - 115; x < cx + 115; x += 5) for (const z of [v1, v3]) if (Math.abs(x - ca) > 6 && Math.abs(x - cb) > 6) o.caja('raya', 2.2, 0.02, 0.14, x, -0.39, z);
  for (let k = 0; k < 9; k++) o.caja('raya', 0.55, 0.02, 3, ca - 5.6, -0.39, v1 - 3.8 + k * 0.95);
  const arbol = (x: number, z: number, s: number) => {
    o.tubo('tronco', 0.09 * s, 1.5 * s, x, -0.4, z, 0.06 * s, 8);
    for (const [dx, dy, dz, q] of [[0, 2.3, 0, 0.95], [0.5, 1.9, 0.2, 0.62], [-0.45, 2, -0.25, 0.66], [0.05, 2.9, 0.1, 0.6]]) o.pon('hoja', 'copa', () => new IcosahedronGeometry(1, 3), x + dx * s, dy * s - 0.4, z + dz * s, {sx: q * s, sy: q * s, sz: q * s});
  };
  for (let k = 0; k < 11; k++) arbol(cx - 21 + k * 9.6, v2, 1.15 + (k % 3) * 0.14);
  for (const [x, z] of [[x0 - 2, z1 + 3.2], [x0 - 6, z1 + 3.2], [x1 + 2, z1 + 3], [x1 + 5.6, z1 + 3], [x1 + 3, cz]]) arbol(x, z, 0.95);
  const casa = (x: number, z: number, w: number, d: number, h: number) => {
    o.caja('casa', w, h, d, x, -0.42, z);
    o.caja('casa', w + 0.3, 0.35, d + 0.3, x, h - 0.42, z);
    for (let y = 1.2; y < h - 1.8; y += 3) { for (let k = -w / 2 + 1.5; k < w / 2 - 0.9; k += 2.4) o.caja('vano', 1.4, 1.6, 0.06, x + k, y, z + d / 2); for (let k = -d / 2 + 1.5; k < d / 2 - 0.9; k += 2.4) o.caja('vano', 0.06, 1.6, 1.4, x + w / 2, y, z + k); }
  };
  for (const [x, z, w, d, h] of [
    [x0 - 27, cz, 16, 20, 12], [x0 - 28, z0 - 16, 18, 20, 18], [cx - 16, z0 - 22, 14, 16, 12], [cx + 5, z0 - 23, 15, 15, 9], [x1 + 27, z1 - 8, 15, 16, 11], [x1 + 49, cz, 18, 18, 17], [x1 + 27, z0 - 14, 16, 18, 16],
    [x0 - 52, cz - 6, 18, 20, 9], [cx - 15, v3 + 17, 20, 16, 7], [cx + 10, v3 + 18, 16, 17, 9], [x1 + 27, v3 + 18, 18, 17, 8], [x0 - 32, v3 + 17, 22, 16, 9],
  ]) casa(x, z, w, d, h);
  const rueda = (x: number, z: number, q: number) => { for (const [m, r, a] of [['llanta', q, 0.32], ['rin', q * 0.55, 0.34]] as [Material, number, number][]) o.en(x, q, z, 0, () => o.pon(m, 'rueda', () => new IcosahedronGeometry(1, 3), 0, 0, 0, {sx: r, sy: r, sz: a / 2})); };
  const auto = (x: number, z: number, ry: number, m: Material) => o.en(x, -0.4, z, ry, () => {
    o.suave(m, 4.3, 0.72, 1.76, 0, 0.36, 0, {}, 0.32);
    o.suave('oscuro', 2.3, 0.62, 1.5, -0.15, 1.02, 0, {}, 0.3);
    o.suave(m, 1.75, 0.09, 1.3, -0.15, 1.6, 0, {}, 0.4);
    for (const s of [-0.62, 0.62]) { o.caja('luz', 0.05, 0.14, 0.34, 2.13, 0.72, s); o.caja('rojo', 0.05, 0.12, 0.34, -2.13, 0.76, s); }
    for (const s of [-0.78, 0.78]) { rueda(1.32, s, 0.34); rueda(-1.32, s, 0.34); }
  });
  for (const [x, z, ry, m] of [[cx + 4, v1 + 2, Math.PI, 'gris'], [cx - 17, v3 - 1.6, 0, 'acento'], [x1 + 20, v1 - 1.8, 0, 'blanco'], [cx + 15, v3 + 1.8, Math.PI, 'negro'], [ca - 1, cz - 6, Math.PI / 2, 'gris'], [cx - 9, v1 - 1.9, 0, 'blanco']] as [number, number, number, Material][]) auto(x, z, ry, m);
  return o.terminar();
}

/** Los hilos dorados que unen un piso con el de abajo cuando la casa está abierta. */
export function hilos(t: Taller, lista: Nivel[]): Group {
  const o = new Obra(t, 'hilos');
  for (const n of lista) {
    const abajo = lista.filter((m) => m.abierto < n.abierto - 1 && seTapan(m, n)).sort((a, b) => b.abierto - a.abierto)[0];
    if (!abajo) continue;
    const [x0, x1, z0, z1] = [Math.max(n.x[0], abajo.x[0]), Math.min(n.x[1], abajo.x[1]), Math.max(n.z[0], abajo.z[0]), Math.min(n.z[1], abajo.z[1])];
    const hasta = n.abierto - n.bloque * APRETADO - 0.45;
    for (const [x, z] of [[x0, z1], [x1, z1], [x1, z0]]) for (let y = abajo.abierto + 0.4; y < hasta - 0.2; y += 0.72) o.caja('acento', 0.05, 0.4, 0.05, x, y, z);
  }
  return o.terminar();
}
