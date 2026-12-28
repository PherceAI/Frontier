import {CylinderGeometry, IcosahedronGeometry} from 'three';
import type {EstadoCosa, ZonaViva} from '@/nucleo/mapa.ts';
import type {Obra} from './taller.ts';

// Un salón se llena con lo que de verdad está listo. El montaje y las personas dicen cuántas mesas y dónde; cada tarea cumplida pone lo suyo.

export type Punto = [number, number, number];
/** Dónde va cada etiqueta y dónde se para la gente, en metros y desde el centro de la zona. */
export interface Anclas {cosas: Record<string, Punto>; lugares: [number, number][]}
interface Puesto {x: number; z: number; ry: number}
interface Mesa extends Puesto {/** Redonda si falta. */ largo?: number}
interface Acomodo {mesas: Mesa[]; sillas: Puesto[]; platos: [number, number][]; s: number}
export interface Region {x0: number; x1: number; z0: number; z1: number}

/** En cuántas columnas caben `n` cosas de `a × b` metros para que salgan lo más grandes posible. */
function rejilla(n: number, w: number, d: number, a: number, b: number, tope = 1.12) {
  let mejor = {c: 1, f: n, s: 0};
  for (let c = 1; c <= n; c++) { const f = Math.ceil(n / c); const s = Math.min(w / (c * a), d / (f * b), tope); if (s > mejor.s + 0.001) mejor = {c, f, s}; }
  return mejor;
}

export function acomodar(montaje: string, n: number, r: Region): Acomodo {
  const [w, d, cx, cz] = [r.x1 - r.x0, r.z1 - r.z0, (r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2];
  const mesas: Mesa[] = [];
  const sillas: Puesto[] = [];
  const platos: [number, number][] = [];
  const enRejilla = (cuantos: number, a: number, b: number, poner: (x: number, z: number, i: number, s: number) => void) => {
    const {c, f, s} = rejilla(cuantos, w, d, a, b);
    for (let i = 0; i < cuantos; i++) {
      const fila = Math.floor(i / c);
      const enFila = fila === f - 1 ? cuantos - c * (f - 1) : c;
      poner(cx + ((i % c) - (enFila - 1) / 2) * Math.max(a * s, Math.min((w / c), a * s * 1.12)), cz + (fila - (f - 1) / 2) * Math.max(b * s, Math.min(d / f, b * s * 1.12)), i, s);
    }
    return s;
  };
  if (montaje === 'auditorio') {
    const s = enRejilla(n, 0.62, 0.98, (x, z) => sillas.push({x: x + Math.sign(x - cx) * 0.38, z, ry: 0}));
    return {mesas, sillas, platos, s: Math.min(s, 1)};
  }
  if (montaje === 'escuela') {
    const s = enRejilla(Math.ceil(n / 2), 1.85, 1.5, (x, z, i, e) => {
      mesas.push({x, z: z - 0.3 * e, ry: Math.PI / 2, largo: 1.5});
      for (const k of [-1, 1]) if (i * 2 + (k + 1) / 2 < n) sillas.push({x: x + k * 0.38 * e, z: z + 0.32 * e, ry: 0});
    });
    return {mesas, sillas, platos, s};
  }
  if (montaje === 'pie') return {mesas, sillas, platos, s: enRejilla(Math.max(1, Math.ceil(n / 7)), 2.3, 2.3, (x, z) => mesas.push({x, z, ry: 0}))};
  if (montaje === 'imperial' || montaje === 'u') {
    const paso = 0.62;
    const tramo = (x: number, z: number, largo: number, aLoLargoDeX: boolean, lados: number[], s: number) => {
      mesas.push({x, z, ry: aLoLargoDeX ? Math.PI / 2 : 0, largo});
      const caben = Math.floor(largo / paso);
      for (const lado of lados) for (let i = 0; i < caben && sillas.length < n; i++) {
        const t = (i - (caben - 1) / 2) * paso * s;
        const [dx, dz] = aLoLargoDeX ? [t, lado * 0.78 * s] : [lado * 0.78 * s, t];
        sillas.push({x: x + dx, z: z + dz, ry: aLoLargoDeX ? (lado > 0 ? 0 : Math.PI) : (lado * Math.PI) / 2});
        platos.push([x + dx * (aLoLargoDeX ? 1 : 0.34), z + dz * (aLoLargoDeX ? 0.34 : 1)]);
      }
    };
    if (montaje === 'imperial') {
      const largo = Math.ceil(n / 2) * paso;
      const k = Math.max(1, Math.ceil(largo / (d * 1.15)));
      const cada = Math.ceil(n / 2 / k) * paso;
      const s = Math.min(1.1, d / (cada + 0.4), w / (k * 2.7));
      for (let i = 0; i < k; i++) tramo(cx + (i - (k - 1) / 2) * Math.min(w / k, 3.2 * s), cz, cada, false, [-1, 1], s);
      return {mesas, sillas, platos, s};
    }
    // En U: el fondo mira a la pantalla y los brazos van a los lados. Si no caben por fuera, también se sienta gente por dentro.
    const base = Math.min(w - 2.2, Math.max(2.5, n * paso * 0.3));
    let brazo = (n * paso - base) / 2;
    const lados = brazo > d - 1.6;
    if (lados) brazo = (n * paso - base) / 4;
    const s = Math.min(1.1, (d - 0.8) / (brazo + 1.6), w / (base + 2.4));
    const abajo = cz + (brazo / 2) * s;
    tramo(cx, abajo, base, true, [1], s);
    for (const k of [-1, 1]) tramo(cx + k * (base / 2 - 0.42) * s, abajo - (brazo / 2 + 0.45) * s, brazo, false, lados ? [k, -k] : [k], s);
    return {mesas, sillas, platos, s};
  }
  const por = n <= 48 ? 8 : 10;
  const total = Math.max(1, Math.ceil(n / por));
  const s = enRejilla(total, 2.95, 2.8, (x, z, i, e) => {
    mesas.push({x, z, ry: 0});
    const aqui = Math.floor(n / total) + (i < n % total ? 1 : 0);
    for (let k = 0; k < aqui; k++) {
      const a = (k / aqui) * Math.PI * 2 + 0.2;
      sillas.push({x: x + Math.sin(a) * 1.13 * e, z: z + Math.cos(a) * 1.13 * e, ry: a});
      platos.push([x + Math.sin(a) * 0.55 * e, z + Math.cos(a) * 0.55 * e]);
    }
  });
  return {mesas, sillas, platos, s};
}

/** Un mantel cae en pliegues. */
function mantel() {
  const g = new CylinderGeometry(0.76, 0.86, 0.75, 96, 5, false);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    if (Math.hypot(x, z) < 0.5) continue;
    const a = Math.atan2(z, x);
    const f = 1 + ((0.375 - y) / 0.75) * (0.055 * Math.sin(a * 14) + 0.02 * Math.sin(a * 23 + 1));
    p.setX(i, x * f);
    p.setZ(i, z * f);
  }
  g.computeVertexNormals();
  return g;
}

export function silla(o: Obra, {x, z, ry}: Puesto, s = 1, lazo?: string | null, y = 0) {
  const [sin, cos] = [Math.sin(ry), Math.cos(ry)];
  const atras = (k: number): [number, number] => [x + sin * k * s, z + cos * k * s];
  const e = {ry, sx: s, sy: s, sz: s};
  o.suave('funda', 0.44, 0.47, 0.44, x, y + 0.235 * (s - 1), z, e);
  const [ax, az] = atras(0.21);
  o.suave('funda', 0.43, 0.56, 0.08, ax, y + 0.44 * s + 0.28 * (s - 1), az, e);
  if (lazo) { const [lx, lz] = atras(0.215); o.caja('lazo', 0.46 * s, 0.11 * s, 0.11 * s, lx, y + 0.6 * s, lz, {ry}, lazo); }
}

/** Dibuja el montaje de un evento en una región. Lo que no tiene tarea propia se da por puesto: nadie lo está esperando. */
export function montar(o: Obra, v: ZonaViva, r: Region, y = 0): Record<string, Punto> {
  const ev = v.evento!;
  const cosa = (objeto: string) => v.cosas.find((c) => c.objeto === objeto);
  const est = (objeto: string): EstadoCosa => cosa(objeto)?.estado ?? 'listo';
  const anclas: Record<string, Punto> = {};
  const conEscenario = ['sonido', 'microfono', 'pantalla'].some(cosa) || ev.montaje === 'auditorio';
  const w = r.x1 - r.x0;
  const cx = (r.x0 + r.x1) / 2;
  const libre = {...r};
  if (conEscenario) {
    const ancho = Math.min(5, w * 0.62);
    const z = r.z0 + 0.85;
    o.caja('tarima', ancho, 0.3, 1.6, cx, y, z);
    if (cosa('sonido')) o.segun(est('sonido'), () => { for (const k of [-1, 1]) o.suave('negro', 0.42, 1.05, 0.42, cx + k * (ancho / 2 - 0.35), y + 0.3, z - 0.3, {}, 0.06); });
    if (cosa('microfono')) o.segun(est('microfono'), () => { o.tubo('negro', 0.17, 0.04, cx - 0.5, y + 0.3, z + 0.4); o.tubo('negro', 0.025, 1.35, cx - 0.5, y + 0.32, z + 0.4, 0.025, 10); o.tubo('negro', 0.045, 0.2, cx - 0.5, y + 1.62, z + 0.4, 0.06, 12); });
    if (cosa('pantalla')) o.segun(est('pantalla'), () => { o.caja('negro', 2.5, 1.5, 0.06, cx + 0.3, y + 0.75, z - 0.68); if (est('pantalla') === 'listo') o.caja('blanco', 2.36, 1.36, 0.02, cx + 0.3, y + 0.82, z - 0.64); });
    Object.assign(anclas, {sonido: [cx - ancho / 2 + 0.35, y + 1.5, z - 0.3], microfono: [cx - 0.5, y + 1.95, z + 0.4], pantalla: [cx + 1, y + 2.3, z - 0.65]});
    libre.z0 += 2.1;
  }
  if (cosa('comida')) {
    const largo = Math.min(4, (r.z1 - libre.z0) * 0.5);
    const [x, z] = [r.x1 - 0.45, libre.z0 + largo / 2 + 0.4];
    o.segun(est('comida'), () => { o.caja('tela', 0.7, 0.8, largo, x, y, z); for (let i = 0; i < Math.floor(largo / 0.8); i++) o.suave('acero', 0.46, 0.22, 0.6, x, y + 0.8, z - largo / 2 + 0.45 + i * 0.8, {}, 0.25); });
    anclas.comida = [x, y + 1.2, z];
    libre.x1 -= 1.15;
  }
  const {mesas, sillas, platos, s} = acomodar(ev.montaje, ev.cantidad, libre);
  const manteles = est('manteles');
  for (const m of mesas) {
    if (m.largo) {
      const conTela = ev.montaje !== 'escuela' || Boolean(cosa('manteles'));
      const plancha = () => { o.caja('tabla', 0.78 * s, 0.05, m.largo! * s, m.x, y + 0.7 * s, m.z, {ry: m.ry}); for (const k of [-1, 1]) o.caja('negro', 0.06, 0.7 * s, 0.06, m.x + Math.sin(m.ry) * k * (m.largo! / 2 - 0.15) * s, y, m.z + Math.cos(m.ry) * k * (m.largo! / 2 - 0.15) * s); };
      if (!conTela) plancha();
      else if (manteles === 'listo') o.caja('tela', 0.84 * s, 0.75 * s, m.largo * s, m.x, y, m.z, {ry: m.ry});
      else { plancha(); o.segun(manteles, () => o.caja('tela', 0.86 * s, 0.76 * s, m.largo! * s, m.x, y, m.z, {ry: m.ry})); }
      continue;
    }
    const alto = ev.montaje === 'pie' ? 1.45 : 1;
    const e = {sx: s * (alto > 1 ? 0.5 : 1), sy: s * alto, sz: s * (alto > 1 ? 0.5 : 1)};
    if (manteles === 'listo') o.pon('tela', 'mantel', mantel, m.x, y + 0.375 * s * alto, m.z, e);
    else {
      o.tubo('tabla', 0.74 * e.sx, 0.05, m.x, y + 0.7 * e.sy, m.z, 0.74 * e.sx, 40);
      o.tubo('negro', 0.06, 0.7 * e.sy, m.x, y, m.z, 0.06, 12);
      o.tubo('negro', 0.32 * e.sx, 0.04, m.x, y, m.z, 0.32 * e.sx, 24);
      o.segun(manteles, () => o.tubo('tela', 0.84 * e.sx, 0.76 * e.sy, m.x, y, m.z, 0.77 * e.sx, 32));
    }
  }
  const alta = (0.75 * s) * (ev.montaje === 'pie' ? 1.45 : 1);
  if (est('adornos') === 'listo' && ['redondas', 'imperial', 'pie'].includes(ev.montaje)) {
    const flor = () => new IcosahedronGeometry(0.055, 1);
    const centros = mesas.flatMap((m): [number, number][] => (m.largo ? Array.from({length: Math.max(1, Math.round(m.largo / 2.4))}, (_, i, n = Math.max(1, Math.round(m.largo! / 2.4))) => [m.x + Math.sin(m.ry) * ((i + 0.5) / n - 0.5) * m.largo! * s, m.z + Math.cos(m.ry) * ((i + 0.5) / n - 0.5) * m.largo! * s]) : [[m.x, m.z]]));
    for (const [x, z] of centros) { o.tubo('copa', 0.07 * s, 0.22 * s, x, y + alta, z, 0.09 * s, 14); for (let k = 0; k < 11; k++) { const a = k * 2.4; const q = (0.04 + (k % 4) * 0.03) * s; o.pon(k % 4 ? 'flor' : 'hoja', 'flor', flor, x + Math.cos(a) * q, y + alta + (0.26 + (k % 4) * 0.04) * s, z + Math.sin(a) * q, {sx: s, sy: s, sz: s}, k % 4 && ev.lazo ? ev.lazo : undefined); } }
  }
  if (cosa('platos') ? est('platos') === 'listo' : platos.length && cosa('comida')) for (const [x, z] of platos) o.tubo('loza', 0.135 * s, 0.018, x, y + alta + 0.004, z, 0.135 * s, 20);
  if (cosa('vasos') && est('vasos') === 'listo') for (const [x, z] of platos) o.tubo('copa', 0.032 * s, 0.14 * s, x + 0.15 * s, y + alta, z + 0.06 * s, 0.04 * s, 10);
  if (cosa('cubiertos') && est('cubiertos') === 'listo') for (const [x, z] of platos) o.caja('acero', 0.018, 0.012, 0.17 * s, x - 0.17 * s, y + alta + 0.004, z);
  // Las que contaron están; las que faltan salen en silueta, al final del salón.
  const c = cosa('sillas');
  const puestas = !c || c.estado === 'listo' ? sillas.length : c.hay !== null && c.de ? Math.min(sillas.length, Math.max(0, c.hay)) : 0;
  const lazo = est('adornos') === 'listo' && ev.montaje !== 'escuela' ? ev.lazo ?? '#d9a034' : null;
  sillas.forEach((p, i) => (i < puestas ? silla(o, p, s, lazo, y) : o.segun(est('sillas'), () => silla(o, p, s, null, y))));
  // La primera que falta: su etiqueta sale encima.
  const f = sillas[Math.min(puestas, sillas.length - 1)];
  if (f) anclas.sillas = [f.x, y + 1.1, f.z];
  const [m0, m1] = [mesas[Math.floor(mesas.length / 2)], mesas[Math.floor(mesas.length / 4)]];
  if (m0) Object.assign(anclas, {manteles: [m0.x, y + alta + 0.35, m0.z], adornos: [m1.x, y + alta + 0.6, m1.z]});
  if (m0) for (const [i, k] of ['platos', 'vasos', 'cubiertos'].entries()) { const m = mesas[(Math.floor(mesas.length / 2) + 1 + i) % mesas.length]; anclas[k] = [m.x, y + alta + 0.3, m.z]; }
  return anclas;
}

/** Un salón libre: las sillas apiladas y las mesas recogidas contra la pared. */
export function recogido(o: Obra, r: Region, capacidad: number, y = 0) {
  const pilas = Math.min(10, Math.max(3, Math.round(capacidad / 14)));
  for (let i = 0; i < pilas; i++) for (let k = 0; k < 5; k++) { const x = r.x0 + 0.45 + i * 0.6; if (x > r.x1 - 0.4) break; o.suave('funda', 0.44, 0.1, 0.44, x, y + 0.36 + k * 0.13, r.z0 + 0.4); o.suave('funda', 0.43, 0.5, 0.07, x, y + 0.42 + k * 0.13, r.z0 + 0.2 - k * 0.012); if (!k) o.caja('funda', 0.4, 0.36, 0.4, x, y, r.z0 + 0.4); }
  const mesas = Math.min(5, Math.max(2, Math.round(capacidad / 30)));
  for (let i = 0; i < mesas; i++) o.pon('tabla', 'disco', () => new CylinderGeometry(0.75, 0.75, 0.05, 40), r.x0 + 0.24 + i * 0.09, y + 0.75, r.z0 + 2.2 + i * 0.05, {rz: Math.PI / 2 - 0.12});
}
