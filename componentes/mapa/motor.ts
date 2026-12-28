import {
  Box3, Color, DirectionalLight, FloatType, Group, HalfFloatType, HemisphereLight, Mesh, NoBlending, OrthographicCamera, PCFShadowMap, PerspectiveCamera, PlaneGeometry,
  PMREMGenerator, Ray, Raycaster, Scene, ShaderMaterial, ShadowMaterial, Vector2, Vector3, WebGLRenderer, WebGLRenderTarget,
} from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import type {ZonaViva} from '@/nucleo/mapa.ts';
import {ALTO, armazon, bloque, calle, ESTIRADO, fachada, filo, hilos, niveles, type Nivel} from './edificio.ts';
import type {Punto} from './salon.ts';
import {Obra, soltar, Taller} from './taller.ts';
import {amoblar, type Amoblada} from './zonas.ts';

// El motor: pone la casa en pantalla y lleva la cámara. No sabe de tareas ni de botones: recibe zonas y avisa dónde quedó cada punto.
//
// Mientras algo se mueve dibuja un cuadro sencillo. Cuando todo se queda quieto suma muchas luces, una por cuadro, hasta que la sombra queda suave;
// al terminar deja de dibujar, así una pantalla abierta todo el día no gasta batería.

/** «fuera» es el edificio cerrado, «abierta» son sus pisos separados, y lo demás es la clave de una zona. */
export type Vista = string;
export interface Margenes {arriba: number; abajo: number; izq: number; der: number}
export interface EnPantalla {x: number; y: number}

const LUCES = 56;
const VUELO = 1150;
const PASEO = 1700;
const FONDO = '#efefed';
const SOL = new Vector3(-0.34, 1, 0.86).normalize();
const grados = (g: number) => (g * Math.PI) / 180;
const suave = (t: number) => (t < 0.5 ? 8 * t ** 4 : 1 - (-2 * t + 2) ** 4 / 2);
const mezcla = (a: number, b: number, t: number) => a + (b - a) * t;
const entre = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
/** Una serie que reparte puntos parejos sin que se note el patrón. */
const reparto = (i: number, base: number) => { let f = 1; let r = 0; for (let k = i; k; k = Math.floor(k / base)) { f /= base; r += f * (k % base); } return r; };

interface Camara {az: number; el: number; dist: number; x: number; y: number; z: number; radio: number; abierto: number; dentro: number}
interface Piso {n: Nivel; grupo: Group; bloque: Group | null; zonas: Map<string, {v: ZonaViva; a: Amoblada; firma: string; ruta: Group | null; pasos: string; filo: Group | null}>}
interface Persona {de: {clave: string; p: Punto}; a: {clave: string; p: Punto}; desde: number}

const PLANO = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';

export class Motor {
  private r: WebGLRenderer;
  private escena = new Scene();
  private cam = new PerspectiveCamera(22, 1, 1, 900);
  private taller: Taller;
  private sol: DirectionalLight;
  private cielo: DirectionalLight;
  private ambiente: HemisphereLight;
  private pisos: Piso[] = [];
  private exterior = new Group();
  private lazos: Group | null = null;
  private suelo: Mesh<PlaneGeometry, ShadowMaterial>;
  private alto = 0;

  private lienzo = new Mesh(new PlaneGeometry(2, 2));
  private escena2 = new Scene().add(this.lienzo);
  private cam2 = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private rapida: WebGLRenderTarget;
  private muestra: WebGLRenderTarget;
  private suma: [WebGLRenderTarget, WebGLRenderTarget];
  private antes: WebGLRenderTarget;
  private promedia: ShaderMaterial;
  private compone: ShaderMaterial;

  private w = 1;
  private h = 1;
  private margenes: Margenes = {arriba: 0, abajo: 0, izq: 0, der: 0};
  private c: Camara = {az: grados(34), el: grados(24), dist: 170, x: 0, y: 15, z: 0, radio: 60, abierto: 0, dentro: 0};
  private de: Camara = this.c;
  private hacia: Camara = this.c;
  private inicio = -1;
  private vista: Vista = 'fuera';
  /** La última zona visitada: al salir, sus vecinos vuelven a su sitio. */
  private zona: string | null = null;
  private giro = {az: 0, el: 0, zoom: 1, x: 0, y: 0};
  private luces = 0;
  private disuelve = 1;
  private sombraVieja = true;
  private cuadro = 0;
  private gente = new Map<string, Persona>();
  private quieto = false;
  private tope: number;
  private lentos = 0;
  private ultimo = 0;
  private muerto = false;

  /** Se llama cada vez que lo que va encima (nombres, personas) tiene que moverse. */
  alPintar: () => void = () => {};

  constructor(private lona: HTMLCanvasElement) {
    this.r = new WebGLRenderer({canvas: lona, antialias: false, powerPreference: 'high-performance'});
    this.r.shadowMap.enabled = true;
    this.r.shadowMap.type = PCFShadowMap;
    this.r.autoClear = false;
    this.tope = matchMedia('(pointer: coarse)').matches ? 1.5e6 : 2.6e6;
    const pm = new PMREMGenerator(this.r);
    this.taller = new Taller(pm.fromScene(new RoomEnvironment(), 0.04).texture);
    pm.dispose();
    this.escena.background = new Color(FONDO);
    const luz = (tam: number) => {
      const l = new DirectionalLight('#ffffff', 0);
      l.castShadow = true;
      l.shadow.mapSize.set(tam, tam);
      l.shadow.bias = -0.0004;
      l.shadow.autoUpdate = false;
      this.escena.add(l, l.target);
      return l;
    };
    this.sol = luz(2048);
    this.sol.color.set('#fff8ee');
    this.cielo = luz(1024);
    this.ambiente = new HemisphereLight('#ffffff', '#e4ded2', 1.5);
    this.escena.add(this.ambiente, this.exterior);
    this.suelo = new Mesh(new PlaneGeometry(400, 400), new ShadowMaterial({opacity: 0, depthWrite: false}));
    this.suelo.rotation.x = -Math.PI / 2;
    this.suelo.receiveShadow = true;
    this.escena.add(this.suelo);

    const fino = this.r.extensions.has('EXT_color_buffer_float') ? FloatType : HalfFloatType;
    const blanco = (type: typeof FloatType | typeof HalfFloatType, samples = 0, depthBuffer = false) => new WebGLRenderTarget(1, 1, {type, samples, depthBuffer});
    this.rapida = blanco(HalfFloatType, 4, true);
    this.muestra = blanco(HalfFloatType, 0, true);
    this.suma = [blanco(fino), blanco(fino)];
    this.antes = blanco(HalfFloatType);
    const plano = (fragmentShader: string, uniforms: Record<string, {value: unknown}>) => new ShaderMaterial({uniforms, vertexShader: PLANO, fragmentShader, depthTest: false, depthWrite: false, blending: NoBlending});
    this.promedia = plano('varying vec2 v;uniform sampler2D a,b;uniform float k;void main(){gl_FragColor=vec4(mix(texture2D(a,v).rgb,texture2D(b,v).rgb,k),1.);}', {a: {value: null}, b: {value: this.muestra.texture}, k: {value: 1}});
    this.compone = plano(`varying vec2 v;uniform sampler2D antes,rapida,fina;uniform float d,k,tono;
      float azar(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      void main(){
        vec3 c=mix(texture2D(rapida,v).rgb,texture2D(fina,v).rgb,k);
        c=mix(texture2D(antes,v).rgb,c,d);
        if(tono>.5){
          c*=1.08;
          c=mix(c,1.-exp(-(c-.72)/.28)*.28,step(.72,c));
          c=mix(c*12.92,1.055*pow(max(c,0.),vec3(1./2.4))-.055,step(.0031308,c));
          c+=(azar(gl_FragCoord.xy)-.5)/255.;
        }
        gl_FragColor=vec4(c,1.);
      }`, {antes: {value: this.antes.texture}, rapida: {value: this.rapida.texture}, fina: {value: null}, d: {value: 1}, k: {value: 0}, tono: {value: 1}});
    lona.addEventListener('webglcontextlost', this.alPerder);
  }

  private alPerder = (e: Event) => { e.preventDefault(); this.muerto = true; this.alCaer(); };
  /** El teléfono se quedó sin memoria para dibujar. La lista de zonas sigue sirviendo sin el dibujo. */
  alCaer: () => void = () => {};

  // ── Lo que recibe ──

  poner(zonas: ZonaViva[], nombre: string) {
    if (!this.pisos.length) this.construir(zonas, nombre);
    let cambio = false;
    const ahora = performance.now();
    for (const v of zonas) {
      const p = this.pisoDe(v.clave);
      if (!p) continue;
      const firma = JSON.stringify([v.evento && [v.evento.id, v.evento.cantidad, v.evento.montaje, v.evento.lazo], v.cosas.filter((c) => c.objeto).map((c) => [c.objeto, c.estado, c.hay]), v.capacidad]);
      const antes = p.zonas.get(v.clave);
      if (antes && antes.firma === firma) antes.v = v;
      else {
        if (antes) { if (!cambio) this.guardarCuadro(); soltar(antes.a.grupo); if (antes.ruta) soltar(antes.ruta); }
        const a = amoblar(this.taller, v);
        a.grupo.position.set((v.x[0] + v.x[1]) / 2 - (p.n.x[0] + p.n.x[1]) / 2, 0, (v.z[0] + v.z[1]) / 2 - (p.n.z[0] + p.n.z[1]) / 2);
        p.grupo.add(a.grupo);
        let f = antes?.filo ?? null;
        if (!f && p.n.zonas.length > 1) { f = filo(this.taller, v); f.position.copy(a.grupo.position); f.visible = false; p.grupo.add(f); }
        p.zonas.set(v.clave, {v, a, firma, ruta: null, pasos: '', filo: f});
        cambio = true;
      }
      this.sentar(v, ahora);
      if (this.trazar(v, cambio || !antes)) cambio = true;
    }
    const estan = new Set(zonas.flatMap((z) => z.gente.map((g) => g.id)));
    for (const id of this.gente.keys()) if (!estan.has(id)) this.gente.delete(id);
    if (cambio) this.refrescar();
    else this.pedir();
  }

  /** Cada quien tiene su lugar en la zona. Si cambió de zona, camina hasta la otra. */
  private sentar(v: ZonaViva, ahora: number) {
    const lugares = this.pisoDe(v.clave)!.zonas.get(v.clave)!.a.lugares;
    const ocupados = new Set(v.gente.map((g) => this.gente.get(g.id)).filter((x) => x?.a.clave === v.clave).map((x) => x!.a.p.join()));
    for (const g of v.gente) {
      const x = this.gente.get(g.id);
      if (x?.a.clave === v.clave) continue;
      let p: Punto | undefined;
      for (let vuelta = 0; !p; vuelta++) for (const [a, b] of lugares) { const q: Punto = [a + (vuelta % 2 ? 0.7 : -0.7) * Math.ceil(vuelta / 2), 0, b]; if (!ocupados.has(q.join())) { p = q; break; } }
      ocupados.add(p.join());
      const a = {clave: v.clave, p};
      this.gente.set(g.id, {de: x?.a ?? a, a, desde: x && !this.quieto ? ahora : -1});
    }
  }

  /** Una línea en el piso, de cada persona a lo que tiene entre manos. Dice a quién le toca qué. */
  private trazar(v: ZonaViva, guardado: boolean): boolean {
    const suya = this.pisoDe(v.clave)!.zonas.get(v.clave)!;
    const [w, d] = [v.x[1] - v.x[0], v.z[1] - v.z[0]];
    const caminos = v.gente.flatMap((g) => {
      const c = v.cosas.find((x) => x.tareaId === g.tareaId);
      const en = c?.objeto && c.estado !== 'listo' ? suya.a.cosas[c.objeto] : null;
      const de = this.gente.get(g.id)?.a.p;
      return en && de ? [{de, en}] : [];
    });
    const pasos = JSON.stringify(caminos);
    if (pasos === suya.pasos) return false;
    if (!guardado) this.guardarCuadro();
    if (suya.ruta) { soltar(suya.ruta); suya.ruta = null; }
    suya.pasos = pasos;
    if (!caminos.length) return true;
    const o = new Obra(this.taller);
    for (const {de, en} of caminos) {
      // Por el borde, como caminaría cualquiera, y hasta el pie de la tarima.
      const lado = (en[0] <= 0 ? -1 : 1) * (w / 2 - 0.42);
      const hasta = Math.max(en[2], -d / 2 + 2.15);
      const puntos: [number, number][] = [[de[0], de[2]], [lado, de[2]], [lado, hasta], [en[0], hasta]];
      for (let i = 0; i < 3; i++) {
        const [[xa, za], [xb, zb]] = [puntos[i], puntos[i + 1]];
        const largo = Math.hypot(xb - xa, zb - za);
        const n = Math.max(1, Math.round(largo / 0.52));
        if (largo > 0.2) for (let k = 0; k < n; k++) o.caja('acento', 0.11, 0.025, 0.3, xa + ((xb - xa) * (k + 0.5)) / n, 0.02, za + ((zb - za) * (k + 0.5)) / n, {ry: Math.atan2(xb - xa, zb - za)});
      }
      o.tubo('blanco', 0.27, 0.025, en[0], 0.02, hasta, 0.27, 32);
      o.tubo('acento', 0.18, 0.035, en[0], 0.02, hasta, 0.18, 32);
    }
    suya.ruta = o.terminar();
    suya.ruta.position.copy(suya.a.grupo.position);
    this.pisoDe(v.clave)!.grupo.add(suya.ruta);
    return true;
  }

  private construir(zonas: ZonaViva[], nombre: string) {
    const lista = niveles(zonas);
    for (const n of lista) {
      const grupo = new Group();
      grupo.add(armazon(this.taller, n));
      let b: Group | null = null;
      if (n.bloque) { b = new Group(); b.add(bloque(this.taller, n)); grupo.add(b); }
      this.escena.add(grupo);
      this.pisos.push({n, grupo, bloque: b, zonas: new Map()});
    }
    const f = fachada(this.taller, lista, nombre);
    this.alto = f.alto;
    this.exterior.add(f.grupo, calle(this.taller, lista));
    this.lazos = hilos(this.taller, lista);
    this.escena.add(this.lazos);
  }

  medir(w: number, h: number, margenes: Margenes) {
    const igual = w === this.w && h === this.h;
    this.margenes = margenes;
    if (!igual) { this.w = w; this.h = h; this.escalar(); }
    this.encuadrar(this.w > 1 && !igual);
  }
  private escalar() {
    const razon = Math.min(devicePixelRatio || 1, 2, Math.sqrt(this.tope / (this.w * this.h)));
    this.r.setPixelRatio(razon);
    this.r.setSize(this.w, this.h, false);
    const [a, b] = [Math.floor(this.w * razon), Math.floor(this.h * razon)];
    for (const t of [this.rapida, this.muestra, ...this.suma, this.antes]) t.setSize(a, b);
    this.disuelve = 1;
  }

  /** Sin movimiento: los cambios de vista son inmediatos. */
  aquietar(si: boolean) { this.quieto = si; }

  ir(vista: Vista) {
    this.vista = vista;
    if (this.pisoDe(vista)) this.zona = vista;
    this.giro = {az: 0, el: 0, zoom: 1, x: 0, y: 0};
    this.encuadrar(false);
  }

  // ── La cámara ──

  private pisoDe(clave: string) { return this.pisos.find((p) => p.n.zonas.some((z) => z.clave === clave)); }

  /** A qué distancia y mirando a dónde entra una caja en el espacio libre de la pantalla. */
  private destino(): Camara {
    const p = this.pisoDe(this.vista);
    const caja = new Box3();
    const puntos: Vector3[] = [];
    const abarca = (b: Box3) => { caja.union(b); for (let i = 0; i < 8; i++) puntos.push(new Vector3(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z)); };
    let [az, el, abierto, dentro] = [grados(34), grados(23), 0, 0];
    if (p) {
      const z = p.n.zonas.find((x) => x.clave === this.vista)!;
      const y = p.n.abierto;
      const bajo = p.n.bloque ? y - p.n.bloque * 0.86 : y;
      abarca(new Box3(new Vector3(z.x[0], bajo, z.z[0]), new Vector3(z.x[1], y + (z.tipo === 'terraza' ? 2.6 : 1.7), z.z[1])));
      [az, el, abierto, dentro] = [grados(this.w < 700 ? 30 : 34), grados(p.n.bloque ? 30 : this.w < 700 ? 46 : 40), 1, 1];
    } else if (this.vista === 'abierta') {
      for (const x of this.pisos) abarca(new Box3(new Vector3(x.n.x[0], x.n.abierto - 0.4, x.n.z[0]), new Vector3(x.n.x[1], x.n.abierto + (x.n.zonas[0].tipo === 'terraza' ? 2.8 : 1.4), x.n.z[1])));
      [az, el, abierto] = [grados(38), grados(27), 1];
    } else {
      const altos = this.pisos.filter((x) => x.n.hasta > 0);
      for (const x of altos.length ? altos : this.pisos) abarca(new Box3(new Vector3(x.n.x[0] - 2, 0, x.n.z[0]), new Vector3(x.n.x[1] + 4, x.n.cerrado + (x.n.zonas[0].tipo === 'terraza' ? 3 : 2.8), x.n.z[1] + 5)));
    }
    az += this.giro.az;
    el = entre(el + this.giro.el, grados(9), grados(78));
    const atras = new Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    const der = new Vector3(Math.cos(az), 0, -Math.sin(az));
    const arr = new Vector3().crossVectors(atras, der);
    const lim = [Infinity, -Infinity, Infinity, -Infinity, -Infinity];
    for (const v of puntos) {
      const [a, b, c] = [v.dot(der), v.dot(arr), v.dot(atras)];
      lim[0] = Math.min(lim[0], a); lim[1] = Math.max(lim[1], a); lim[2] = Math.min(lim[2], b); lim[3] = Math.max(lim[3], b); lim[4] = Math.max(lim[4], c);
    }
    const centro = caja.getCenter(new Vector3());
    const {arriba, abajo, izq, der: d} = this.margenes;
    const [lw, lh] = [Math.max(120, this.w - izq - d), Math.max(120, this.h - arriba - abajo)];
    const tan = Math.tan(grados(this.cam.fov) / 2);
    const aire = p ? 1.08 : 1.03;
    const cerca = Math.max(((lim[3] - lim[2]) * aire * this.h) / lh, ((lim[1] - lim[0]) * aire * this.h) / lw) / (2 * tan);
    const mira = centro.addScaledVector(der, (lim[0] + lim[1]) / 2 - centro.dot(der)).addScaledVector(arr, (lim[2] + lim[3]) / 2 - centro.dot(arr));
    const dist = (cerca + (lim[4] - mira.dot(atras)) * 0.55) / this.giro.zoom;
    const porPixel = (2 * dist * tan) / this.h;
    mira.addScaledVector(der, -this.giro.x * porPixel).addScaledVector(arr, this.giro.y * porPixel);
    const radio = this.vista === 'fuera' ? 58 : caja.getSize(new Vector3()).length() / 2 + (p ? 2.5 : 1);
    return {az, el, dist, x: mira.x, y: mira.y, z: mira.z, radio, abierto, dentro};
  }

  private encuadrar(ya: boolean) {
    if (!this.pisos.length) return;
    const d = this.destino();
    if (ya || this.quieto) { this.c = d; this.inicio = -1; } else { this.de = {...this.c}; this.hacia = d; this.inicio = performance.now(); }
    this.sombraVieja = true;
    this.refrescar();
  }

  girar(dx: number, dy: number) { this.giro.az -= dx * 0.006; this.giro.el += dy * 0.005; this.manual(); }
  acercar(factor: number) { this.giro.zoom = entre(this.giro.zoom * factor, 0.6, 3.2); this.manual(); }
  mover(dx: number, dy: number) { const m = Math.max(this.w, this.h) * 0.7; this.giro.x = entre(this.giro.x + dx, -m, m); this.giro.y = entre(this.giro.y + dy, -m, m); this.manual(); }
  private manual() {
    const topes = [grados(9), grados(78)];
    const base = this.vista === 'fuera' ? 23 : this.vista === 'abierta' ? 27 : 40;
    this.giro.el = entre(this.giro.el, topes[0] - grados(base), topes[1] - grados(base));
    if (this.inicio >= 0) this.hacia = this.destino();
    else this.c = this.destino();
    this.refrescar();
  }

  /** Qué zona hay debajo del dedo. */
  tocada(x: number, y: number): string | null {
    const rayo = new Raycaster();
    rayo.setFromCamera(new Vector2((x / this.w) * 2 - 1, 1 - (y / this.h) * 2), this.enFoco());
    let mejor: {clave: string; d: number} | null = null;
    const v = new Vector3();
    const local = new Ray();
    for (const p of this.pisos) {
      if (!p.grupo.visible) continue;
      local.copy(rayo.ray);
      for (const z of p.n.zonas) {
        const y0 = p.grupo.position.y;
        const caja = new Box3(new Vector3(z.x[0], y0 - (p.n.bloque ? p.n.bloque * 0.86 : 0.4), z.z[0]), new Vector3(z.x[1], y0 + ALTO * 0.45, z.z[1]));
        const en = local.intersectBox(caja, v);
        const d = en?.distanceTo(rayo.ray.origin) ?? Infinity;
        if (en && (!mejor || d < mejor.d)) mejor = {clave: z.clave, d};
      }
    }
    return mejor?.clave ?? null;
  }

  // ── Dónde queda cada cosa en la pantalla ──

  private enFoco() {
    const {az, el, dist, x, y, z} = this.c;
    this.cam.aspect = this.w / this.h;
    this.cam.position.set(x + Math.sin(az) * Math.cos(el) * dist, y + Math.sin(el) * dist, z + Math.cos(az) * Math.cos(el) * dist);
    this.cam.lookAt(x, y, z);
    this.corre(0, 0);
    this.cam.updateMatrixWorld();
    return this.cam;
  }
  private corre(jx: number, jy: number) {
    const {arriba, abajo, izq, der} = this.margenes;
    this.cam.setViewOffset(this.w, this.h, (der - izq) / 2 + jx, (abajo - arriba) / 2 + jy, this.w, this.h);
  }
  private enPantalla(v: Vector3): EnPantalla { v.project(this.cam); return {x: ((v.x + 1) / 2) * this.w, y: ((1 - v.y) / 2) * this.h}; }
  private mundo(clave: string, [x, y, z]: Punto): Vector3 | null {
    const p = this.pisoDe(clave);
    const a = p?.zonas.get(clave)?.a;
    return p && a ? new Vector3(x, y, z).add(a.grupo.position).add(p.grupo.position) : null;
  }
  /** Un punto de una zona, medido desde su centro en metros. */
  punto(clave: string, en: Punto): EnPantalla | null { const v = this.mundo(clave, en); return v && this.enPantalla(v); }
  /** Dónde va la etiqueta de una cosa que falta. */
  ancla(clave: string, objeto: string): EnPantalla | null { const a = this.pisoDe(clave)?.zonas.get(clave)?.a.cosas[objeto]; return a ? this.punto(clave, a) : null; }
  /** De dónde a dónde va una zona en la pantalla, y el punto de su suelo por donde se la señala. */
  marco(clave: string): {izq: number; der: number; x: number; y: number} | null {
    const p = this.pisoDe(clave);
    const z = p?.n.zonas.find((q) => q.clave === clave);
    if (!p || !z) return null;
    const d = (z.z[1] - z.z[0]) / 2;
    const nivel = [[p.n.x[0], p.n.z[0]], [p.n.x[1], p.n.z[0]], [p.n.x[0], p.n.z[1]], [p.n.x[1], p.n.z[1]]].map(([x, zz]) => this.enPantalla(new Vector3(x, p.grupo.position.y, zz)).x);
    const c = this.punto(clave, [0, p.n.bloque ? -p.n.bloque * 0.43 : 0, p.n.bloque ? d : 0])!;
    return {izq: Math.min(...nivel), der: Math.max(...nivel), x: c.x, y: c.y};
  }
  persona(id: string): (EnPantalla & {andando: boolean; clave: string}) | null {
    const g = this.gente.get(id);
    if (!g) return null;
    const b = this.mundo(g.a.clave, g.a.p);
    const t = g.desde < 0 ? 1 : Math.min(1, (performance.now() - g.desde) / PASEO);
    if (!b) return null;
    if (t < 1) { const a = this.mundo(g.de.clave, g.de.p); if (a) { b.lerpVectors(a, b, suave(t)); b.y += Math.sin(t * Math.PI) * 1.2; } } else g.desde = -1;
    return {...this.enPantalla(b), andando: t < 1, clave: g.a.clave};
  }

  // ── Dibujar ──

  private refrescar() { this.luces = 0; this.pedir(); }
  private pedir() { if (!this.cuadro && !this.muerto) this.cuadro = requestAnimationFrame(this.paso); }

  /** Pone cada piso en su sitio según cuánto se abrió la casa y si la cámara está adentro de una zona. */
  private acomodar() {
    const {abierto, dentro} = this.c;
    const suyo = this.zona ? this.pisoDe(this.zona) : undefined;
    for (const p of this.pisos) {
      const lejos = suyo && p !== suyo && Math.abs(p.n.abierto - suyo.n.abierto) > 0.5 ? Math.sign(p.n.abierto - suyo.n.abierto) * 74 * dentro : 0;
      p.grupo.position.set((p.n.x[0] + p.n.x[1]) / 2, mezcla(p.n.cerrado, p.n.abierto, abierto) + lejos, (p.n.z[0] + p.n.z[1]) / 2);
      p.grupo.visible = Math.abs(lejos) < 73 && (abierto > 0.001 || p.n.zonas[0].tipo === 'terraza');
      for (const [clave, z] of p.zonas) if (z.filo) z.filo.visible = dentro > 0.6 && clave === this.zona;
      if (p.bloque) p.bloque.scale.y = mezcla(ESTIRADO, 1, abierto);
    }
    const f = 1 - entre(abierto * 2.4, 0, 1);
    this.exterior.visible = f > 0;
    this.taller.desvanecer('fachada', f);
    const h = entre((abierto - 0.75) * 4, 0, 1) * entre(1 - dentro * 2, 0, 1);
    if (this.lazos) this.lazos.visible = h > 0;
    this.taller.desvanecer('hilos', h);
    const abajo = Math.min(...this.pisos.map((p) => p.n.abierto));
    this.suelo.position.y = mezcla(abajo, suyo?.n.abierto ?? abajo, dentro) - 0.46;
    this.suelo.material.opacity = 0.16 * abierto;
    this.suelo.visible = abierto > 0;
    this.escena.updateMatrixWorld();
  }

  private alumbrar() {
    const {x, y, z, radio} = this.c;
    for (const l of [this.sol, this.cielo]) {
      l.target.position.set(x, y, z);
      Object.assign(l.shadow.camera, {left: -radio, right: radio, top: radio, bottom: -radio, near: 1, far: radio * 6});
      l.shadow.normalBias = radio / 900;
      l.shadow.camera.updateProjectionMatrix();
    }
  }
  private desde(l: DirectionalLight, dir: Vector3) { l.position.copy(l.target.position).addScaledVector(dir.normalize(), this.c.radio * 3); }

  private pasada(m: ShaderMaterial, en: WebGLRenderTarget | null) { this.lienzo.material = m; this.r.setRenderTarget(en); this.r.render(this.escena2, this.cam2); }
  private fina() { return this.suma[this.luces % 2]; }

  /** Guarda lo que se está viendo, para que lo nuevo aparezca encima sin un salto. */
  private guardarCuadro() {
    if (this.w <= 1) return;
    this.componer(this.antes, 0);
    this.disuelve = 0;
  }
  private componer(en: WebGLRenderTarget | null, tono: number) {
    const u = this.compone.uniforms;
    u.fina.value = this.fina().texture;
    const k = entre(this.luces / (LUCES * 0.45), 0, 1);
    u.k.value = k * k * (3 - 2 * k);
    // Mientras guarda lo de antes no puede leerlo a la vez.
    u.d.value = en ? 1 : suave(this.disuelve);
    if (en) u.antes.value = this.rapida.texture;
    u.tono.value = tono;
    this.pasada(this.compone, en);
    if (en) u.antes.value = this.antes.texture;
  }

  private paso = (t: number) => {
    this.cuadro = 0;
    if (this.muerto || !this.pisos.length || this.w <= 1) return;
    const dt = Math.min(100, t - this.ultimo);
    this.ultimo = t;
    const vuela = this.inicio >= 0;
    if (vuela) {
      const k = Math.min(1, (performance.now() - this.inicio) / VUELO);
      const e = suave(k);
      for (const q of Object.keys(this.c) as (keyof Camara)[]) this.c = {...this.c, [q]: mezcla(this.de[q], this.hacia[q], e)};
      if (k >= 1) { this.inicio = -1; this.c = {...this.hacia}; }
      this.luces = 0;
      this.sombraVieja = true;
      // Si el teléfono no alcanza, baja un poco la nitidez en vez de ir a saltos.
      this.lentos = dt > 38 ? this.lentos + 1 : Math.max(0, this.lentos - 1);
      if (this.lentos > 9 && this.tope > 7e5) { this.tope *= 0.6; this.lentos = 0; this.escalar(); }
    }
    const anda = [...this.gente.values()].some((g) => g.desde >= 0);
    if (this.disuelve < 1) this.disuelve = Math.min(1, this.disuelve + dt / 650);

    if (this.luces === 0) {
      this.acomodar();
      this.alumbrar();
      const cam = this.enFoco();
      this.desde(this.sol, SOL.clone());
      this.sol.intensity = 1.6;
      this.cielo.intensity = 0;
      this.ambiente.intensity = 2.05;
      this.sol.shadow.needsUpdate = this.sombraVieja || this.disuelve < 1;
      this.sombraVieja = false;
      this.r.setRenderTarget(this.rapida);
      this.r.clear();
      this.r.render(this.escena, cam);
      this.alPintar();
    } else if (anda) { this.enFoco(); this.alPintar(); }

    if (this.inicio < 0 && this.luces < LUCES) {
      const i = this.luces + 1;
      this.desde(this.sol, SOL.clone().add(new Vector3(reparto(i, 2) - 0.5, reparto(i, 3) - 0.5, reparto(i, 5) - 0.5).multiplyScalar(0.085)));
      const [u, a] = [reparto(i, 2), reparto(i, 3) * Math.PI * 2];
      this.desde(this.cielo, new Vector3(Math.sqrt(u) * Math.cos(a), Math.sqrt(1 - u) + 0.08, Math.sqrt(u) * Math.sin(a)));
      this.sol.intensity = 1.6;
      this.cielo.intensity = 0.95;
      this.ambiente.intensity = 1.5;
      this.sol.shadow.needsUpdate = this.cielo.shadow.needsUpdate = true;
      this.sombraVieja = true;
      this.enFoco();
      this.corre(reparto(i, 5) - 0.5, reparto(i, 7) - 0.5);
      this.r.setRenderTarget(this.muestra);
      this.r.clear();
      this.r.render(this.escena, this.cam);
      this.promedia.uniforms.a.value = this.fina().texture;
      this.promedia.uniforms.k.value = 1 / i;
      this.pasada(this.promedia, this.suma[i % 2]);
      this.luces = i;
      this.enFoco();
    }
    this.componer(null, 1);
    if (this.inicio >= 0 || this.luces < LUCES || this.disuelve < 1 || anda) this.pedir();
  };

  /** Ya no queda nada por dibujar: sirve para saber que la imagen está completa. */
  get listo() { return !this.cuadro && this.luces >= LUCES; }

  dispose() {
    this.muerto = true;
    cancelAnimationFrame(this.cuadro);
    this.lona.removeEventListener('webglcontextlost', this.alPerder);
    this.escena.traverse((o) => { if (o instanceof Mesh && o.userData.propia) o.geometry.dispose(); });
    for (const t of [this.rapida, this.muestra, ...this.suma, this.antes]) t.dispose();
    this.promedia.dispose();
    this.compone.dispose();
    this.taller.dispose();
    this.r.dispose();
  }
}
