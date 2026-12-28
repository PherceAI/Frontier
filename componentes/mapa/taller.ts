import {
  BoxGeometry, BufferGeometry, CanvasTexture, CylinderGeometry, EdgesGeometry, Euler, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Quaternion,
  RepeatWrapping, SRGBColorSpace, Vector3, type MeshStandardMaterialParameters, type Texture,
} from 'three';
import {LineMaterial} from 'three/addons/lines/LineMaterial.js';
import {LineSegments2} from 'three/addons/lines/LineSegments2.js';
import {LineSegmentsGeometry} from 'three/addons/lines/LineSegmentsGeometry.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import type {EstadoCosa} from '@/nucleo/mapa.ts';

// El taller: materiales y formas que se usan muchas veces. Todo lo que se repite se dibuja de un solo golpe (instancias), así la casa entera cabe en un teléfono.

/** Lo de adentro siempre se ve; la fachada se desvanece al abrir la casa, y los hilos que unen los pisos aparecen. */
export type Capa = 'interior' | 'fachada' | 'hilos';

const MATERIALES = {
  muro: ['#fbfbfa'], nucleo: ['#e9e8e5'], losa: ['#f7f6f4'], panel: ['#e6d3a8'], marco: ['#3a3733', {roughness: 0.45}], techo: ['#2c2a27'], acento: ['#d9a034', {roughness: 0.4, metalness: 0.15}],
  vidrio: ['#59646c', {roughness: 0.1, metalness: 0.4}], oscuro: ['#262a2e', {roughness: 0.15}], claro: ['#dfeaee', {transparent: true, opacity: 0.24, roughness: 0.05, depthWrite: false}],
  cristal: ['#eaf1f3', {transparent: true, opacity: 0.07, roughness: 0.4, depthWrite: false}],
  madera: ['#c79a56'], tabla: ['#b98a4c', {roughness: 0.6}], celosia: ['#cf9530', {roughness: 0.45}], piso: ['#ffffff', {roughness: 0.6}], marmol: ['#e7e5e0', {roughness: 0.45}], alfombra: ['#9c8968'], baldosa: ['#e7e8e7', {roughness: 0.4}],
  cemento: ['#e3e1dc'], terraza: ['#e8e4db'], cesped: ['#8fae72', {roughness: 1}], hoja: ['#87a172'], tronco: ['#8a7f70'], verde: ['#dde5d3'],
  suelo: ['#f1f1ef'], vereda: ['#fbfbfa'], calle: ['#dcdddc'], raya: ['#ffffff'], casa: ['#f4f4f2'], vano: ['#d9dad9'],
  blanco: ['#ffffff', {roughness: 0.5}], llanta: ['#2a2a2b'], rin: ['#d9d9d6', {roughness: 0.4}], luz: ['#fff3cf'], rojo: ['#c8412b'], gris: ['#bdbcb8', {roughness: 0.4}],
  tela: ['#ffffff', {roughness: 0.95}], funda: ['#f6f3ec', {roughness: 0.95}], lazo: ['#d9a034', {roughness: 0.5}], flor: ['#d9a034'], loza: ['#ffffff', {roughness: 0.25}], copa: ['#ffffff', {transparent: true, opacity: 0.45, roughness: 0.05}],
  negro: ['#2a2927', {roughness: 0.6}], tarima: ['#6e4c31', {roughness: 0.55}], acero: ['#c9ccce', {roughness: 0.28, metalness: 0.65}], maquina: ['#f2f3f3', {roughness: 0.35}], carton: ['#cfab78', {roughness: 0.9}], bronce: ['#4f7f78', {roughness: 0.5}], ladrillo: ['#8f5a3c', {roughness: 0.7}],
} satisfies Record<string, [string, MeshStandardMaterialParameters?]>;
export type Material = keyof typeof MATERIALES;
const CON_REFLEJO = new Set<Material>(['vidrio', 'oscuro', 'claro', 'copa', 'acero', 'marmol']);
const SIN_SOMBRA = new Set<Material>(['claro', 'cristal', 'copa']);

/** El color de lo que falta: rojo si nadie lo tiene, dorado si viene en camino, gris si todavía no toca. */
export const COLOR_DE: Record<Exclude<EstadoCosa, 'listo'>, string> = {falta: '#cf3513', camino: '#b87a10', luego: '#8b857b'};

/** Tablas de madera, dibujadas una vez. Cada repetición son cuatro metros. */
function tablas(): Texture {
  const k = document.createElement('canvas');
  k.width = k.height = 1024;
  const q = k.getContext('2d')!;
  for (let i = 0; i < 16; i++) for (let j = -1; j < 4; j++) {
    const t = ((i * 37 + j * 53 + 53) % 17) / 17;
    const y = j * 340 + ((i * 131) % 340);
    q.fillStyle = `hsl(36 ${40 + t * 8}% ${74 + t * 8}%)`;
    q.fillRect(i * 64, y, 64, 340);
    q.strokeStyle = 'rgba(90,60,25,.15)';
    q.lineWidth = 1.5;
    q.strokeRect(i * 64, y, 64, 340);
  }
  const t = new CanvasTexture(k);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

export class Taller {
  private materiales = new Map<string, MeshStandardMaterial>();
  private formas = new Map<string, BufferGeometry>();
  private bordes = new Map<string, Float32Array>();
  private fantasmas = new Map<string, {lleno: MeshBasicMaterial; linea: LineMaterial}>();
  private opacidad: Record<Capa, number> = {interior: 1, fachada: 1, hilos: 1};
  private madera = tablas();
  constructor(private reflejo: Texture) {}

  material(nombre: Material, capa: Capa, tinte?: string): MeshStandardMaterial {
    const clave = `${nombre}/${capa}/${tinte ?? ''}`;
    let m = this.materiales.get(clave);
    if (!m) {
      const [color, extra] = MATERIALES[nombre] as [string, MeshStandardMaterialParameters?];
      m = new MeshStandardMaterial({color: tinte ?? color, roughness: 0.85, ...extra, ...(nombre === 'piso' && {map: this.madera}), ...(CON_REFLEJO.has(nombre) && {envMap: this.reflejo, envMapIntensity: nombre === 'marmol' ? 0.3 : 1})});
      m.userData = {base: m.opacity, vidrio: m.transparent, capa};
      this.materiales.set(clave, m);
      this.aplicar(m);
    }
    return m;
  }
  private aplicar(m: MeshStandardMaterial) {
    const o = this.opacidad[m.userData.capa as Capa];
    const transparente = m.userData.vidrio || o < 1;
    if (m.transparent !== transparente) { m.transparent = transparente; m.needsUpdate = true; }
    m.opacity = m.userData.base * o;
  }
  desvanecer(capa: Capa, o: number) {
    if (this.opacidad[capa] === o) return;
    this.opacidad[capa] = o;
    for (const m of this.materiales.values()) if (m.userData.capa === capa) this.aplicar(m);
  }
  forma(clave: string, crear: () => BufferGeometry): BufferGeometry {
    let g = this.formas.get(clave);
    if (!g) this.formas.set(clave, (g = crear()));
    return g;
  }
  borde(clave: string, g: BufferGeometry): Float32Array {
    let b = this.bordes.get(clave);
    if (!b) { const e = new EdgesGeometry(g, 28); b = e.attributes.position.array as Float32Array; this.bordes.set(clave, b); e.dispose(); }
    return b;
  }
  fantasma(color: string) {
    let f = this.fantasmas.get(color);
    if (!f) this.fantasmas.set(color, (f = {lleno: new MeshBasicMaterial({color, transparent: true, opacity: 0.2, depthWrite: false}), linea: new LineMaterial({color, linewidth: 1.25})}));
    return f;
  }
  dispose() {
    for (const m of this.materiales.values()) m.dispose();
    for (const g of this.formas.values()) g.dispose();
    for (const f of this.fantasmas.values()) { f.lleno.dispose(); f.linea.dispose(); }
    this.madera.dispose();
  }
}

export interface Giro {ry?: number; rx?: number; rz?: number; sx?: number; sy?: number; sz?: number}
interface Lote {forma: BufferGeometry; clave: string; material: Material; tinte?: string; color: string | null; en: Matrix4[]}

/** Una obra junta piezas y las entrega en un grupo. Con `falta`, lo que se ponga sale como silueta: es algo que todavía no está. */
export class Obra {
  readonly grupo = new Group();
  private lotes = new Map<string, Lote>();
  private color: string | null = null;
  private marco: Matrix4 | null = null;
  constructor(private t: Taller, private capa: Capa = 'interior') {}

  /** Lo que se dibuje adentro de `f` sale según su estado: entero si está listo, en silueta si falta. */
  segun(estado: EstadoCosa, f: () => void) {
    this.color = estado === 'listo' ? null : COLOR_DE[estado];
    f();
    this.color = null;
  }
  /** Dibuja `f` con su centro en otra parte y girado. */
  en(x: number, y: number, z: number, ry: number, f: () => void) {
    const antes = this.marco;
    const m = new Matrix4().makeRotationY(ry).setPosition(x, y, z);
    this.marco = antes ? antes.clone().multiply(m) : m;
    f();
    this.marco = antes;
  }
  pon(material: Material, clave: string, crear: () => BufferGeometry, x: number, y: number, z: number, {ry = 0, rx = 0, rz = 0, sx = 1, sy = 1, sz = 1}: Giro = {}, tinte?: string) {
    const lote = `${clave}/${material}/${tinte ?? ''}/${this.color ?? ''}`;
    let l = this.lotes.get(lote);
    if (!l) this.lotes.set(lote, (l = {forma: this.t.forma(clave, crear), clave, material, tinte, color: this.color, en: []}));
    const m = new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(rx, ry, rz)), new Vector3(sx, sy, sz));
    l.en.push(this.marco ? m.premultiply(this.marco) : m);
  }
  /** Una caja apoyada en `y`. */
  caja(m: Material, w: number, h: number, d: number, x: number, y: number, z: number, g: Giro = {}, tinte?: string) {
    this.pon(m, 'caja', () => new BoxGeometry(1, 1, 1), x, y + h / 2, z, {...g, sx: w, sy: h, sz: d}, tinte);
  }
  /** Una caja con los bordes suaves. En silueta va recta: así se le ven las aristas. */
  suave(m: Material, w: number, h: number, d: number, x: number, y: number, z: number, g: Giro = {}, k = 0.12) {
    if (this.color) return this.caja(m, w, h, d, x, y, z, g);
    this.pon(m, `suave:${[w, h, d, k].map((n) => n.toFixed(3))}`, () => new RoundedBoxGeometry(w, h, d, 2, Math.min(w, h, d) * k), x, y + h / 2, z, g);
  }
  tubo(m: Material, r: number, h: number, x: number, y: number, z: number, arriba = r, lados = 24) {
    this.pon(m, `tubo:${(arriba / r).toFixed(2)}:${lados}`, () => new CylinderGeometry(arriba / r, 1, 1, lados), x, y + h / 2, z, {sx: r, sy: h, sz: r});
  }
  /** Un piso con su textura a escala real. */
  suelo(m: Material, w: number, d: number, x = 0, z = 0, y = 0.005) {
    const g = new PlaneGeometry(w, d);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / 4, (uv.getY(i) * d) / 4);
    const p = new Mesh(g, this.t.material(m, this.capa));
    p.rotation.x = -Math.PI / 2;
    p.position.set(x, y, z);
    p.receiveShadow = true;
    p.userData.propia = true;
    this.grupo.add(p);
  }
  letrero(texto: string, ancho: number, alto: number, color: string, x: number, y: number, z: number, ry = 0) {
    const k = document.createElement('canvas');
    k.width = 1024;
    k.height = Math.round((1024 * alto) / ancho);
    const q = k.getContext('2d')!;
    q.fillStyle = color;
    q.font = `600 ${k.height * 0.8}px ${getComputedStyle(document.body).fontFamily}`;
    q.textAlign = 'center';
    q.textBaseline = 'middle';
    q.fillText(texto.toUpperCase(), 512, k.height * 0.54, 1000);
    const map = new CanvasTexture(k);
    map.colorSpace = SRGBColorSpace;
    const p = new Mesh(new PlaneGeometry(ancho, alto), new MeshBasicMaterial({map, transparent: true}));
    p.position.set(x, y, z);
    p.rotation.y = ry;
    p.userData = {propia: true, letrero: true};
    this.grupo.add(p);
  }
  terminar(): Group {
    const lineas = new Map<string, number[]>();
    const v = new Vector3();
    for (const l of this.lotes.values()) {
      const suyo = l.color ? this.t.fantasma(l.color).lleno : this.t.material(l.material, this.capa, l.tinte);
      const m = new InstancedMesh(l.forma, suyo, l.en.length);
      l.en.forEach((x, i) => m.setMatrixAt(i, x));
      m.castShadow = !l.color && !SIN_SOMBRA.has(l.material);
      m.receiveShadow = !l.color;
      if (l.color) m.renderOrder = 5;
      this.grupo.add(m);
      if (!l.color) continue;
      const borde = this.t.borde(l.clave, l.forma);
      const trazo = lineas.get(l.color) ?? [];
      for (const x of l.en) for (let i = 0; i < borde.length; i += 3) { v.set(borde[i], borde[i + 1], borde[i + 2]).applyMatrix4(x); trazo.push(v.x, v.y, v.z); }
      lineas.set(l.color, trazo);
    }
    for (const [color, trazo] of lineas) {
      const s = new LineSegments2(new LineSegmentsGeometry().setPositions(trazo), this.t.fantasma(color).linea);
      s.renderOrder = 6;
      s.userData.propia = true;
      this.grupo.add(s);
    }
    this.lotes.clear();
    return this.grupo;
  }
}

/** Suelta lo que un grupo tenía solo para él. Las formas y los materiales del taller se quedan. */
export function soltar(g: Group) {
  g.traverse((o) => {
    if (o instanceof InstancedMesh) o.dispose();
    else if (o.userData.propia && o instanceof Mesh) { o.geometry.dispose(); if (o.userData.letrero) { const m = o.material as MeshBasicMaterial; m.map?.dispose(); m.dispose(); } }
  });
  g.removeFromParent();
}
