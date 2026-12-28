import {CylinderGeometry, IcosahedronGeometry, type Group} from 'three';
import type {ZonaViva} from '@/nucleo/mapa.ts';
import {montar, recogido, type Anclas, type Punto, type Region} from './salon.ts';
import {Obra, type Material, type Taller} from './taller.ts';

// Cada clase de zona con lo que tiene adentro. Son los muebles de siempre: lo que cambia (el evento, lo que falta, la gente) llega de las tareas.
// Todo se mide desde el centro de la zona, así que un plano distinto da otra casa sin tocar esto.

export interface Amoblada extends Anclas {grupo: Group}
type Lugares = [number, number][];
/** Un mueble largo, visto de frente: crece hacia x y mira hacia +z. */
type Mueble = (largo: number) => void;

const VUELTA = Math.PI / 2;

function planta(o: Obra, x: number, z: number, s = 1) {
  o.tubo('negro', 0.22 * s, 0.46 * s, x, 0, z, 0.27 * s, 20);
  for (let i = 0; i < 18; i++) {
    const a = i * 2.4;
    o.pon('hoja', 'mata', () => new IcosahedronGeometry(0.17, 1), x + Math.cos(a) * 0.2 * s, (0.62 + (i % 6) * 0.13) * s, z + Math.sin(a) * 0.2 * s, {sx: s, sy: s, sz: s});
  }
}
function sillaNegra(o: Obra, x: number, z: number, ry: number) {
  o.en(x, 0, z, ry, () => { o.suave('negro', 0.42, 0.09, 0.42, 0, 0.4, 0); o.suave('negro', 0.42, 0.42, 0.06, 0, 0.5, 0.2); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) o.caja('negro', 0.045, 0.42, 0.045, a * 0.17, 0, b * 0.17); });
}
function estante(o: Obra, largo: number, carga: Material, niveles = 4, fondo = 0.55) {
  const alto = 0.25 + niveles * 0.46;
  for (const x of [-largo / 2, 0, largo / 2]) for (const z of [-fondo / 2, fondo / 2]) o.caja('marco', 0.05, alto, 0.05, x, 0, z);
  for (let i = 0; i < niveles; i++) {
    const y = 0.16 + i * 0.46;
    o.caja('acento', largo + 0.05, 0.05, fondo + 0.04, 0, y, 0);
    for (let x = -largo / 2 + 0.26, k = i; x < largo / 2 - 0.12; k++) {
      const w = 0.3 + ((k * 7 + i * 3) % 4) * 0.05;
      const h = 0.18 + ((k * 5 + i) % 4) * 0.045;
      if ((k * 3 + i) % 7) o.caja(carga === 'carton' && k % 4 === 1 ? 'blanco' : carga, w, h, fondo * 0.8, x, y + 0.05, 0);
      x += w + 0.07;
    }
  }
}
function lavadora(o: Obra, x: number, alto = 1.15) {
  o.suave('maquina', 0.92, alto, 0.86, x, 0, 0, {}, 0.05);
  const disco = (m: Material, r: number, z: number) => o.pon(m, 'tapa', () => new CylinderGeometry(1, 1, 1, 32), x, alto * 0.48, z, {rx: VUELTA, sx: r, sy: 0.05, sz: r});
  disco('acero', 0.32, 0.435);
  disco('oscuro', 0.25, 0.45);
  o.caja('negro', 0.5, 0.06, 0.02, x + 0.1, alto - 0.16, 0.432);
}

const RECEPCION = (o: Obra, w: number, d: number): Lugares => {
  const z = -d / 2 + 2.1;
  const largo = Math.min(3.6, w * 0.6);
  o.caja('madera', largo + 0.4, 2, 0.1, 0, 0, -d / 2 + 0.35);
  for (let i = 0; i < 9; i++) o.caja('celosia', 0.06, 2, 0.06, (i / 8 - 0.5) * (largo + 0.2), 0, -d / 2 + 0.43);
  o.suave('negro', largo, 1, 0.7, 0, 0, z, {}, 0.03);
  o.caja('acento', largo + 0.14, 0.07, 0.84, 0, 1, z);
  o.caja('acento', largo, 0.05, 0.02, 0, 0.28, z + 0.36);
  for (const x of [-0.8, 0.8]) o.caja('negro', 0.5, 0.32, 0.03, x, 1.1, z - 0.1, {rx: -0.12});
  const sala = d / 2 - 2;
  o.caja('alfombra', Math.min(4, w * 0.62), 0.02, 2.7, 0, 0.01, sala);
  o.tubo('madera', 0.42, 0.36, 0, 0.02, sala, 0.42, 32);
  for (const k of [-1, 1]) o.en(k * 1.35, 0, sala, k * VUELTA, () => { o.suave('funda', 1.9, 0.4, 0.8, 0, 0.02, 0, {}, 0.2); o.suave('funda', 1.9, 0.45, 0.22, 0, 0.36, 0.33, {}, 0.3); });
  planta(o, -w / 2 + 0.55, -d / 2 + 0.7);
  planta(o, w / 2 - 0.55, d / 2 - 0.6, 0.9);
  // El carro de las maletas
  o.en(w / 2 - 0.8, 0, z + 0.6, 0.3, () => { o.caja('acento', 0.6, 0.06, 1, 0, 0.16, 0); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) o.caja('acento', 0.04, 1.2, 0.04, a * 0.27, 0.2, b * 0.46); o.suave('marco', 0.4, 0.5, 0.26, 0, 0.22, -0.2); o.suave('ladrillo', 0.42, 0.34, 0.3, 0, 0.22, 0.2); });
  return [[-0.8, z - 0.75], [0.8, z - 0.75], [0, z + 1.1], [-w / 2 + 1, sala - 1.8], [w / 2 - 1.2, sala - 1.7]];
};

const RESTAURANTE = (o: Obra, w: number, d: number): Lugares => {
  // La barra del desayuno, contra la pared del fondo
  const barra = Math.min(w - 1, 5);
  o.caja('blanco', barra, 0.9, 0.7, 0, 0, -d / 2 + 0.6);
  o.caja('tabla', barra + 0.1, 0.06, 0.8, 0, 0.9, -d / 2 + 0.6);
  for (let i = 0; i < Math.floor(barra / 0.8); i++) o.suave('acero', 0.56, 0.2, 0.42, -barra / 2 + 0.45 + i * 0.8, 0.96, -d / 2 + 0.6, {}, 0.25);
  const [c, f] = [Math.max(2, Math.floor(w / 2.3)), Math.max(2, Math.floor((d - 1.6) / 2.1))];
  for (let i = 0; i < c; i++) for (let j = 0; j < f; j++) o.en(((i + 0.5) / c - 0.5) * (w - 0.3), 0, -d / 2 + 1.5 + ((j + 0.5) / f) * (d - 1.7), 0, () => {
    o.suave('tabla', 0.8, 0.05, 0.8, 0, 0.7, 0);
    o.tubo('negro', 0.05, 0.7, 0, 0, 0, 0.05, 10);
    o.tubo('negro', 0.26, 0.03, 0, 0, 0, 0.26, 20);
    for (let k = 0; k < 4; k++) sillaNegra(o, Math.sin(k * VUELTA) * 0.66, Math.cos(k * VUELTA) * 0.66, k * VUELTA);
  });
  return [[-w / 4, -d / 2 + 1.35], [w / 4, -d / 2 + 1.35], [0, d / 2 - 0.35], [w / 2 - 0.35, 0]];
};

const COCINA = (o: Obra, w: number, d: number): Lugares => {
  const meson: Mueble = (l) => { o.caja('acero', l, 0.86, 0.72, 0, 0, 0); o.caja('blanco', l - 0.1, 0.6, 0.02, 0, 0.12, 0.365); o.caja('acero', l + 0.04, 0.05, 0.78, 0, 0.86, 0); };
  const olla = (x: number, y: number, z: number, r: number, h = r * 1.1) => { o.tubo('acero', r, h, x, y, z, r, 24); o.tubo('marco', r * 0.94, 0.012, x, y + h, z, r * 0.94, 24); };
  // Al fondo: la refrigeradora, la hornilla con su campana y el lavabo
  const z = -d / 2 + 0.55;
  o.suave('acero', 1.5, 2, 0.8, -w / 2 + 0.95, 0, z, {}, 0.03);
  o.caja('marco', 0.02, 1.8, 0.02, -w / 2 + 0.95, 0.1, z + 0.41);
  for (const k of [-0.1, 0.1]) o.caja('marco', 0.03, 0.5, 0.05, -w / 2 + 0.95 + k, 0.85, z + 0.42);
  const l = w - 2.4;
  const x = w / 2 - 0.35 - l / 2;
  o.en(x, 0, z, 0, () => meson(l));
  const hornilla = x - l / 4;
  o.caja('negro', 1.7, 0.03, 0.62, hornilla, 0.91, z);
  for (const [a, b] of [[-0.55, -0.15], [0, -0.15], [0.55, -0.15], [-0.55, 0.16], [0, 0.16], [0.55, 0.16]]) o.tubo('marco', 0.11, 0.02, hornilla + a, 0.94, z + b, 0.11, 20);
  olla(hornilla - 0.55, 0.96, z - 0.1, 0.17, 0.26);
  olla(hornilla + 0.5, 0.96, z + 0.08, 0.15, 0.12);
  o.caja('negro', 0.7, 0.02, 0.46, x + l / 4, 0.905, z);
  o.tubo('acero', 0.025, 0.34, x + l / 4, 0.92, z - 0.26, 0.025, 10);
  // La isla donde se emplata
  const isla = Math.min(w - 2, 4.4);
  for (const k of [-0.9, 1.35]) {
    if (k > 1 && d < 6) continue;
    o.en(0, 0, k, 0, () => { o.caja('acero', isla, 0.06, 1, 0, 0.84, 0); o.caja('acero', isla - 0.2, 0.04, 0.86, 0, 0.28, 0); for (const a of [-1, 1]) for (const b of [-1, 1]) o.caja('acero', 0.06, 0.84, 0.06, a * (isla / 2 - 0.08), 0, b * 0.42); });
    if (k < 0) { olla(-isla / 3, 0.9, k, 0.2, 0.28); for (let i = 0; i < 4; i++) o.tubo('loza', 0.14, 0.03, isla / 8 + i * 0.36, 0.9, k + (i % 2) * 0.22 - 0.1, 0.14, 22); o.suave('tabla', 0.5, 0.04, 0.34, -isla / 10, 0.9, k + 0.2); }
    else { for (let i = 0; i < 3; i++) o.suave('acero', 0.5, 0.16, 0.34, -isla / 3 + i * 0.62, 0.9, k, {}, 0.2); for (let i = 0; i < 5; i++) o.tubo('hoja', 0.07, 0.09, isla / 5 + (i % 3) * 0.17, 0.9, k + Math.floor(i / 3) * 0.18 - 0.1, 0.09, 12); }
    olla(isla / 3, 0.32, k, 0.2, 0.24); olla(0, 0.32, k, 0.17, 0.2);
  }
  o.en(-w / 2 + 0.4, 0, 1.6, VUELTA, () => estante(o, Math.min(2.6, d * 0.35), 'loza', 4, 0.45));
  return [[-0.8, 0.22], [1.1, 0.22], [hornilla, z + 0.85], [-1.2, d / 2 - 0.7], [1.2, d / 2 - 0.7]];
};

const LAVANDERIA = (o: Obra, w: number, d: number): Lugares => {
  const n = Math.max(3, Math.min(8, Math.floor((w - 0.8) / 1.02)));
  const z = -d / 2 + 0.6;
  o.en(0, 0, z, 0, () => { for (let i = 0; i < n; i++) lavadora(o, (i - (n - 1) / 2) * 1.02); });
  // La mesa de doblar, con sus pilas
  const mesa = Math.min(w * 0.55, 4);
  o.en(-w * 0.12, 0, -0.1, 0, () => {
    o.caja('tabla', mesa, 0.07, 1.05, 0, 0.82, 0);
    for (const a of [-1, 1]) for (const b of [-1, 1]) o.caja('negro', 0.07, 0.82, 0.07, a * (mesa / 2 - 0.12), 0, b * 0.42);
    for (let i = 0; i < Math.floor(mesa / 0.72); i++) for (let k = 0; k < 3 + (i % 3); k++) o.suave(k === 2 ? 'panel' : 'tela', 0.5, 0.075, 0.42, -mesa / 2 + 0.45 + i * 0.72, 0.89 + k * 0.078, (i % 2) * 0.16 - 0.08, {}, 0.4);
  });
  const l = Math.min(3, d * 0.4);
  o.en(w / 2 - 0.42, 0, 0.7, VUELTA, () => estante(o, l, 'tela', 4, 0.5));
  // Los carros de la ropa
  for (const [x, zz, m] of [[-w / 2 + 0.9, d / 2 - 1.1, 'tela'], [-w / 2 + 2.3, d / 2 - 1, 'panel']] as const) o.en(x, 0, zz, 0.15, () => { o.caja('acero', 0.98, 0.05, 0.66, 0, 0.16, 0); o.suave('blanco', 0.94, 0.58, 0.62, 0, 0.22, 0, {}, 0.08); for (let i = 0; i < 5; i++) o.pon(m, 'bulto', () => new IcosahedronGeometry(0.2, 2), (i - 2) * 0.17, 0.82 + (i % 2) * 0.05, (i % 3) * 0.12 - 0.12, {sy: 0.7}); });
  return [[-w * 0.12 - 0.8, 0.9], [-w * 0.12 + 0.9, 0.9], [0.6, z + 1.05], [-1.6, z + 1.05], [w / 4, d / 2 - 0.8]];
};

const BODEGA = (o: Obra, w: number, d: number, alta: boolean): Lugares => {
  const filas = Math.max(2, Math.floor((w - 0.6) / 1.75));
  const largo = d * (alta ? 0.52 : 0.6);
  for (let i = 0; i < filas; i++) o.en(-w / 2 + 0.55 + (i * (w - 1.1)) / (filas - 1), 0, -d / 2 + 0.5 + largo / 2, VUELTA, () => estante(o, largo, 'carton', alta ? 4 : 4));
  if (alta) {
    // La principal va bajo llave: una reja con su candado
    const z = -d / 2 + largo + 1.1;
    for (let x = -w / 2 + 0.1; x <= w / 2 - 0.05; x += 0.2) o.caja('marco', 0.035, 1.9, 0.035, x, 0, z);
    for (const y of [0.05, 0.95, 1.86]) o.caja('marco', w - 0.15, 0.05, 0.05, 0, y, z);
    for (const x of [-0.6, 0.6]) o.caja('acento', 0.07, 1.96, 0.07, x, 0, z);
    o.suave('acento', 0.2, 0.2, 0.1, 0.44, 0.86, z + 0.08, {}, 0.2);
    o.suave('tabla', 1.2, 0.05, 0.6, w / 2 - 0.9, 0.74, d / 2 - 0.7);
    o.caja('negro', 1, 0.74, 0.05, w / 2 - 0.9, 0, d / 2 - 0.7);
    return [[-0.9, z + 0.8], [0.6, z + 0.9], [-w / 2 + 0.7, d / 2 - 0.5]];
  }
  // Abajo se recibe: la balanza, los palés y el carro
  o.en(-w / 2 + 1, 0, d / 2 - 1.1, 0, () => { for (const k of [-0.45, 0, 0.45]) o.caja('tabla', 1.15, 0.1, 0.16, 0, 0, k); o.caja('tabla', 1.15, 0.04, 1.05, 0, 0.1, 0); for (let i = 0; i < 7; i++) o.caja(i % 3 ? 'carton' : 'blanco', 0.5, 0.36, 0.46, (i % 2 ? 0.27 : -0.27), 0.14 + Math.floor(i / 4) * 0.37, (Math.floor(i / 2) % 2 ? 0.25 : -0.25)); });
  o.en(w / 2 - 1, 0, d / 2 - 1.2, -0.2, () => { o.suave('acero', 0.6, 0.12, 0.7, 0, 0, 0); o.caja('acero', 0.06, 1, 0.06, 0, 0.1, -0.32); o.suave('negro', 0.34, 0.22, 0.05, 0, 1.05, -0.3); });
  return [[0, d / 2 - 1.2], [0.7, d / 2 - 2], [-0.8, d / 2 - 2.1]];
};

/** Lo alto: la pasarela de césped, sus faroles y el pabellón de vidrio. */
const TERRAZA = (o: Obra, w: number, d: number): {lugares: Lugares; region: Region} => {
  const zp = -d / 2 + d * 0.62;
  const [x0, x1, z0, z1] = [-w / 2 + 0.5, w / 2 - 0.5, zp - d * 0.56, zp];
  const largo = d / 2 - zp;
  o.caja('cesped', w * 0.42, 0.05, largo - 0.2, 0, 0, zp + largo / 2);
  o.caja('cesped', w * 0.94, 0.04, 0.5, 0, 0, zp + 0.3);
  for (const k of [-1, 1]) {
    const x = k * w * 0.21;
    o.caja('ladrillo', 0.16, 0.12, largo - 0.3, x, 0.95, zp + largo / 2);
    for (let i = 0; i <= 4; i++) o.caja('marco', 0.06, 0.95, 0.06, x, 0, zp + 0.25 + (i * (largo - 0.55)) / 4);
    for (const y of [0.3, 0.6]) o.caja('marco', 0.03, 0.03, largo - 0.4, x, y, zp + largo / 2);
    for (const f of [0.18, 0.52, 0.86]) { const z = zp + largo * f; o.tubo('bronce', 0.05, 0.9, x, 1.05, z, 0.035, 12); o.tubo('bronce', 0.17, 0.24, x - k * 0.18, 1.78, z, 0.07, 18); o.caja('bronce', 0.24, 0.05, 0.05, x - k * 0.09, 1.95, z); o.pon('luz', 'foco', () => new IcosahedronGeometry(0.09, 2), x - k * 0.18, 1.74, z); }
  }
  // El pabellón: columnas de acero y un techo de vidrio que deja ver adentro
  for (const x of [x0, (x0 + x1) / 2, x1]) for (const z of [z0, (z0 + z1) / 2, z1]) if (x !== (x0 + x1) / 2 || z !== (z0 + z1) / 2) o.caja('marco', 0.12, 2.6, 0.12, x, 0, z);
  for (const x of [x0, (x0 + x1) / 2, x1]) o.caja('marco', 0.12, 0.14, z1 - z0 + 0.7, x, 2.6, (z0 + z1) / 2);
  const vigas = Math.round((z1 - z0) / 1.1);
  for (let i = 0; i <= vigas; i++) o.caja('marco', x1 - x0 + 0.7, 0.07, 0.07, 0, 2.74, z0 + ((z1 - z0) * i) / vigas);
  o.caja('cristal', x1 - x0 + 0.7, 0.03, z1 - z0 + 0.7, 0, 2.82, (z0 + z1) / 2);
  o.caja('claro', x1 - x0, 1.1, 0.03, 0, 0, z0);
  o.caja('claro', 0.03, 1.1, z1 - z0, x0, 0, (z0 + z1) / 2);
  for (let i = 0; i < 22; i++) o.pon('hoja', 'mata', () => new IcosahedronGeometry(0.17, 1), x0 + 0.2 + (i / 21) * (x1 - x0 - 0.4), 2.5 - (i % 3) * 0.12, z0 + 0.12);
  // La barra
  o.caja('ladrillo', 2.4, 1.05, 0.55, -w / 2 + 2, 0, z0 + 0.75);
  o.caja('tabla', 2.6, 0.07, 0.72, -w / 2 + 2, 1.05, z0 + 0.75);
  for (let i = 0; i < 3; i++) o.tubo('negro', 0.17, 0.72, -w / 2 + 1.3 + i * 0.7, 0, z0 + 1.45, 0.17, 18);
  return {lugares: [[-w / 2 + 2, z0 + 0.3], [0, zp + 1.2], [1.4, z1 - 0.5], [-1.2, z1 - 0.5], [0, zp + largo * 0.65]], region: {x0: x0 + 0.3, x1: x1 - 0.3, z0: z0 + 2, z1: z1 - 0.2}};
};

/** Las mesas de siempre de la terraza, cuando no hay evento. */
function mesasAltas(o: Obra, r: Region) {
  const [c, f] = [Math.max(2, Math.floor((r.x1 - r.x0) / 2.4)), Math.max(1, Math.floor((r.z1 - r.z0) / 2))];
  for (let i = 0; i < c; i++) for (let j = 0; j < f; j++) o.en(r.x0 + ((i + 0.5) / c) * (r.x1 - r.x0), 0, r.z0 + ((j + 0.5) / f) * (r.z1 - r.z0), 0, () => { o.tubo('blanco', 0.42, 0.74, 0, 0, 0, 0.46, 28); for (const k of [-1, 1]) sillaNegra(o, k * 0.72, 0, (k * Math.PI) / 2); });
}

/** El último piso de habitaciones, abierto: el pasillo al medio y un cuarto a cada lado. */
const CUARTOS = (o: Obra, w: number, d: number): Lugares => {
  const n = Math.max(3, Math.round(d / 2.6));
  const paso = d / n;
  o.caja('alfombra', 1.3, 0.02, d - 0.2, 0, 0.01, 0);
  for (const k of [-1, 1]) {
    const x = k * (w / 4 + 0.32);
    const hondo = w / 2 - 0.75;
    for (let i = 0; i < n; i++) {
      const z = -d / 2 + (i + 0.5) * paso;
      if (i) o.caja('muro', hondo, 0.8, 0.1, x, 0, z - paso / 2);
      o.caja('muro', 0.1, 0.8, paso - 0.85, k * 0.72, 0, z + 0.42);
      o.en(x + k * hondo * 0.12, 0, z, k * VUELTA, () => { o.suave('madera', 1.35, 0.3, 1.75, 0, 0, 0, {}, 0.05); o.suave('tela', 1.3, 0.22, 1.7, 0, 0.28, 0, {}, 0.3); o.caja('panel', 1.32, 0.03, 0.55, 0, 0.5, -0.45); o.caja('madera', 1.6, 0.8, 0.07, 0, 0, 0.92); for (const a of [-0.32, 0.32]) o.suave('blanco', 0.5, 0.12, 0.32, a, 0.48, 0.62, {}, 0.45); });
    }
  }
  return [[0, d / 2 - 0.8], [0, -d / 6], [0, d / 6], [0, -d / 2 + 1]];
};

export const SUELO: Record<string, Material> = {recepcion: 'marmol', restaurante: 'marmol', cocina: 'baldosa', lavanderia: 'baldosa', bodega: 'cemento', terraza: 'terraza', cuartos: 'marmol'};

export function amoblar(t: Taller, v: ZonaViva): Amoblada {
  const o = new Obra(t);
  const w = v.x[1] - v.x[0];
  const d = v.z[1] - v.z[0];
  o.suelo(SUELO[v.tipo] ?? (v.piso < 0 ? 'alfombra' : 'piso'), w, d);
  let cosas: Record<string, Punto> = {};
  let lugares: Lugares;
  const todo: Region = {x0: -w / 2 + 0.35, x1: w / 2 - 0.35, z0: -d / 2 + 0.3, z1: d / 2 - 0.9};
  if (v.tipo === 'terraza') {
    const {lugares: l, region} = TERRAZA(o, w, d);
    lugares = l;
    if (v.evento) cosas = montar(o, v, region);
    else mesasAltas(o, region);
  } else if (v.tipo === 'recepcion') lugares = RECEPCION(o, w, d);
  else if (v.tipo === 'restaurante' && !v.evento) lugares = RESTAURANTE(o, w, d);
  else if (v.tipo === 'cocina') lugares = COCINA(o, w, d);
  else if (v.tipo === 'lavanderia') lugares = LAVANDERIA(o, w, d);
  else if (v.tipo === 'bodega') lugares = BODEGA(o, w, d, v.piso > 0);
  else if (v.tipo === 'cuartos') lugares = CUARTOS(o, w, d);
  else {
    if (v.evento) cosas = montar(o, v, todo);
    else recogido(o, todo, v.capacidad ?? 40);
    for (const k of [-1, 1]) if (w > 7) planta(o, k * (w / 2 - 0.45), -d / 2 + 0.5, 0.9);
    // La gente se ve en el borde de adelante, donde no tapa las mesas.
    lugares = [0.5, 0.24, 0.76, 0.1, 0.9, 0.37, 0.63].map((f) => [-w / 2 + f * w, d / 2 - 0.42]);
  }
  return {grupo: o.terminar(), cosas, lugares};
}
