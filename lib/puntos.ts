// Todo lo que se mueve en Torre está hecho de puntos: su cara, la onda de su tarjeta y el piso del mapa.
// Solo dibuja lo que la pantalla ya sabe; aquí no se decide nada. Un solo reloj para todos, a 30 cuadros por segundo:
// lo que no está a la vista, o una pestaña oculta, no gasta batería.

export type Humor = 'bien' | 'apuro' | 'piensa' | 'feliz' | 'duerme';
/** Con cuánto va lo que la persona está contando, de 0 a 1. */
export interface Medida {n: number; poco: boolean}
export interface Nodo {x: number; y: number; luz: 'ayuda' | 'curso' | 'calma'}
type Punto = [x: number, y: number, radio: number];

const CUADRO_MS = 32;
const VUELTA = Math.PI * 2;
const SUENO_MS = 90_000;
const QUIETO = 'torre:quieto';

/* ---------- Con movimiento o sin él ---------- */

const alCambiar = new Set<() => void>();
let loPidio = false;
let preparado = false;
const prefiereQuieto = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Lo pide el aparato o lo pidió la persona desde Torre. */
export const estaQuieto = () => loPidio || prefiereQuieto();
export function ponQuieto(si: boolean) {
  loPidio = si;
  document.documentElement.toggleAttribute('data-quieto', si);
  try { localStorage.setItem(QUIETO, si ? 'si' : 'no'); } catch { /* no se recuerda, pero funciona */ }
  for (const v of vivos) v.sucio = true;
  for (const f of alCambiar) f();
}
/** Para que un botón sepa cómo está. */
export const oirQuieto = (f: () => void) => { alCambiar.add(f); return () => { alCambiar.delete(f); }; };

/* ---------- El reloj, y qué está haciendo la persona ---------- */

const vivos = new Set<Lienzo>();
const mira = {x: 0, y: 0, en: -1e9};
let gesto = 0;
let ojo: IntersectionObserver;
let regla: ResizeObserver;
let cuadro = 0;
let ultimo = 0;

function preparar() {
  if (preparado) return;
  preparado = true;
  gesto = performance.now();
  try { loPidio = localStorage.getItem(QUIETO) === 'si'; } catch { /* sin memoria: se mueve */ }
  document.documentElement.toggleAttribute('data-quieto', loPidio);
  for (const f of alCambiar) f();
  const de = (c: Element) => [...vivos].find((v) => v.lienzo === c);
  ojo = new IntersectionObserver((l) => { for (const e of l) { const v = de(e.target); if (v) v.aLaVista = e.isIntersecting; } });
  regla = new ResizeObserver((l) => { for (const e of l) de(e.target)?.medir(); });
  const mirar = (x: number, y: number) => { gesto = performance.now(); mira.x = x; mira.y = y; mira.en = gesto; };
  addEventListener('pointermove', (e) => mirar(e.clientX, e.clientY), {passive: true});
  addEventListener('pointerdown', (e) => mirar(e.clientX, e.clientY), {passive: true});
  addEventListener('keydown', () => { gesto = performance.now(); });
  // Si escribe, mira lo que escribe.
  addEventListener('focusin', (e) => { if (e.target instanceof HTMLInputElement) { const b = e.target.getBoundingClientRect(); mirar(b.left + b.width / 2, b.top + b.height / 2); } });
}

function reloj(t: number) {
  cuadro = vivos.size ? requestAnimationFrame(reloj) : 0;
  if (t - ultimo < CUADRO_MS) return;
  const paso = Math.min(80, t - ultimo) / 1000;
  ultimo = t;
  const quieto = estaQuieto();
  for (const v of vivos) if (v.aLaVista && v.ancho && (!quieto || v.sucio)) { v.sucio = false; v.pintar(t, paso, quieto); }
}

abstract class Lienzo {
  aLaVista = false;
  sucio = true;
  ancho = 0;
  alto = 0;
  protected x: CanvasRenderingContext2D;
  constructor(readonly lienzo: HTMLCanvasElement) {
    preparar();
    this.x = lienzo.getContext('2d')!;
    vivos.add(this);
    ojo.observe(lienzo);
    regla.observe(lienzo);
    if (!cuadro) cuadro = requestAnimationFrame(reloj);
  }
  quitar() { vivos.delete(this); ojo.unobserve(this.lienzo); regla.unobserve(this.lienzo); }
  medir() {
    const r = Math.min(2, devicePixelRatio || 1);
    [this.ancho, this.alto] = [this.lienzo.clientWidth, this.lienzo.clientHeight];
    [this.lienzo.width, this.lienzo.height] = [this.ancho * r, this.alto * r];
    this.x.setTransform(r, 0, 0, r, 0, 0);
    this.alMedir();
    this.sucio = true;
  }
  protected alMedir() {}
  abstract pintar(t: number, paso: number, quieto: boolean): void;
  protected puntos(lista: Punto[], color: string) {
    if (!lista.length) return;
    this.x.fillStyle = color;
    this.x.beginPath();
    for (const [a, b, r] of lista) { this.x.moveTo(a + r, b); this.x.arc(a, b, r, 0, VUELTA); }
    this.x.fill();
  }
}

/* ---------- La cara: 9 por 9 luces ---------- */

const LADO = 9;
/** «o» es una luz blanca; «x», una naranja. */
const DIBUJO = {
  apuro: ['.........', '...o.o...', '.oo...oo.', '.........', '..oo.oo..', '..oo.oo..', '.........', '.........', '.........'],
  feliz: ['.........', '.........', '.........', '..o...o..', '.o.o.o.o.', '.........', '.........', '.........', '.........'],
  duerme: ['.........', '.........', '.........', '.........', '.........', '.ooo.ooo.', '.........', '.........', '.........'],
  listo: ['.........', '.........', '.......x.', '......xx.', '.x...xx..', '.xx.xx...', '..xxx....', '...x.....', '.........'],
};
const LISTO_MS = 1100;
const tope = (v: number) => Math.max(-1, Math.min(1, v));
const alUno = (v: number) => Math.max(0, Math.min(1, v));
/** Cuánto de la luz «l» cae dentro de un ojo centrado en «c» y de medio ancho «m». */
const tapa = (l: number, c: number, m: number) => Math.max(0, Math.min(l + 0.5, c + m) - Math.max(l - 0.5, c - m));

/** Mira lo que la persona toca, piensa, se alegra, se preocupa y, si nadie se mueve, se duerme. */
export class Cara extends Lienzo {
  /** En calma puede dormirse. Si algo espera a alguien, no. */
  puedeDormir = false;
  private humor: Humor = 'bien';
  private venia = false;
  private desde = 0;
  private medida: Medida | null = null;
  private dormida = false;
  private despierta = -1e9;
  private blanco = new Float32Array(LADO * LADO);
  private naranja = new Float32Array(LADO * LADO);
  private va = {x: 0, y: 0, cerca: 0, parpado: 1, boca: 0};
  private quiere = {x: 0, y: 0, cerca: 0};
  private parpadeo = performance.now() + 1800;
  private pasea = 0;

  poner(h: Humor) {
    if (h === this.humor) return;
    this.venia = this.humor === 'piensa';
    this.humor = h;
    this.desde = performance.now();
    this.sucio = true;
  }
  contar(m: Medida | null) { this.medida = m; this.sucio = true; }

  private dormir(t: number, quieto: boolean) {
    const si = !quieto && this.puedeDormir && t - gesto > SUENO_MS;
    if (si === this.dormida) return;
    this.dormida = si;
    if (!si) this.despierta = t;
    this.lienzo.closest('.ser')?.toggleAttribute('data-dormido', si);
  }

  pintar(t: number, _paso: number, quieto: boolean) {
    this.dormir(t, quieto);
    const {va, x, ancho: n} = this;
    const h: Humor = this.dormida ? 'duerme' : t - this.despierta < 1300 && this.humor === 'bien' ? 'feliz' : this.humor;
    const suave = quieto ? 1 : 0.34;
    const paso = n / 10.6;
    const margen = (n - paso * (LADO - 1)) / 2;
    if (t > this.parpadeo + 130) this.parpadeo = t + 2600 + Math.random() * 3800;
    const cierra = !quieto && t > this.parpadeo;
    const piensa = h === 'piensa';
    // Al terminar de pensar, un visto por un momento.
    const listo = !quieto && this.venia && t - this.desde < LISTO_MS && h !== 'piensa' && h !== 'apuro';
    const dibujo = listo ? DIBUJO.listo : h === 'bien' || h === 'piensa' ? null : DIBUJO[h];

    if (!quieto && t - mira.en < 6000) {
      const b = this.lienzo.getBoundingClientRect();
      const [dx, dy] = [mira.x - b.left - b.width / 2, mira.y - b.top - b.height / 2];
      this.quiere = {x: tope(dx / (Math.max(innerWidth, 500) * 0.4)), y: tope(dy / (innerHeight * 0.5)), cerca: Math.hypot(dx, dy) < 120 ? 1 : 0};
    } else if (!quieto && t > this.pasea) {
      this.pasea = t + 2400 + Math.random() * 3600;
      this.quiere = Math.random() < 0.45 ? {x: 0, y: 0, cerca: 0} : {x: Math.random() * 1.4 - 0.7, y: Math.random() * 1.2 - 0.3, cerca: 0};
    }
    const q = h === 'bien' && !quieto ? this.quiere : {x: 0, y: 0, cerca: 0};
    const medida = !dibujo && !piensa ? this.medida : null;
    const lento = quieto ? 1 : suave * 0.62;
    va.x += (q.x - va.x) * lento;
    va.y += (q.y - va.y) * lento;
    va.cerca += (q.cerca - va.cerca) * lento;
    va.parpado += ((cierra ? 0.12 : 1) - va.parpado) * Math.min(1, suave * 2);
    va.boca += ((medida?.n ?? 0) - va.boca) * lento;

    const cabeza = this.lienzo.parentElement!;
    cabeza.style.transform = quieto ? '' : `perspective(${n * 5}px) rotateX(${(-va.y * 9).toFixed(1)}deg) rotateY(${(va.x * 12).toFixed(1)}deg)`;
    cabeza.style.setProperty('--bx', `${50 - va.x * 38}%`);
    cabeza.style.setProperty('--by', `${22 - va.y * 18}%`);

    const ojoY = 4 + va.y * (medida ? 0.4 : 1) - (medida ? 1 : 0);
    const ojoAlto = (1.5 + va.cerca * 0.5) * va.parpado;
    const [mx, my] = [Math.round(va.x), Math.round(va.y)];
    x.clearRect(0, 0, n, n);
    for (let f = 0; f < LADO; f++) for (let c = 0; c < LADO; c++) {
      let [b, r] = [0, 0];
      if (piensa) r = Math.max(0, 1 - Math.abs(f - (4 + Math.sin(c * 0.8 - t / 170) * 2.4)) * 0.85);
      else if (dibujo) {
        const p = listo ? dibujo[f][c] : dibujo[f - my]?.[c - mx];
        b = p === 'o' ? 1 : 0;
        r = p === 'x' ? 1 : 0;
      } else {
        b = Math.min(1, tapa(f, ojoY, ojoAlto) * (tapa(c, 2.5 + va.x, 1) + tapa(c, 5.5 + va.x, 1))) ** 1.9;
        // La boca se va llenando con lo que la persona cuenta: naranja si no alcanza.
        if (medida && f === 7 && c > 0 && c < 8) { const l = alUno(va.boca * 7 - (c - 1)); if (medida.poco) r = l; else b = Math.max(b, l); }
      }
      const i = f * LADO + c;
      const B = (this.blanco[i] += (b - this.blanco[i]) * suave);
      const R = (this.naranja[i] += (r - this.naranja[i]) * suave);
      x.beginPath();
      x.arc(margen + c * paso, margen + f * paso, paso * (0.24 + Math.max(B, R) * 0.17), 0, VUELTA);
      x.fillStyle = R > B ? `rgba(255,116,52,${0.12 + R * 0.88})` : `rgba(255,255,255,${0.12 + B * 0.88})`;
      x.fill();
    }
  }
}

/* ---------- La onda ---------- */

/** Una sábana de puntos. Corre mientras revisa y se calma cuando ya sabe. */
export class Onda extends Lienzo {
  pensando = false;
  private pulso = -1e9;
  private k = 2.4;
  private fuerza = 0.68;

  /** Acaba de decir algo: una cresta la recorre. */
  avisar() { this.pulso = performance.now(); this.sucio = true; }

  pintar(t: number, paso: number, quieto: boolean) {
    const {ancho: w, alto: h} = this;
    this.fuerza += ((this.pensando ? 1 : 0.68) - this.fuerza) * Math.min(1, paso * 2.2);
    if (!quieto) this.k += paso * (this.pensando ? 2.6 : 0.85);
    const grupos: Punto[][] = Array.from({length: 8}, () => []);
    const filas = Math.max(7, Math.min(13, Math.round(h / 11)));
    const columnas = Math.ceil(w / 12) + 8;
    const edad = t - this.pulso;
    for (let f = 0; f < filas; f++) {
      const z = f / (filas - 1);
      const sep = 0.72 + z * 0.46;
      const piso = h * (0.2 + 0.72 * z ** 1.35);
      const alza = h * (0.1 + 0.13 * z) * (0.55 + this.fuerza);
      for (let c = 0; c < columnas; c++) {
        const x = w / 2 + (c - columnas / 2) * 12 * sep;
        if (x < -4 || x > w + 4) continue;
        const o = Math.sin(c * 0.2 - this.k * 1.3 + z * 2.6) * 0.6 + Math.sin(c * 0.085 + this.k * 0.7 - z * 4.2) * 0.4;
        let n = Math.max(0, o) ** 1.4;
        if (!quieto && edad < 1400) { const d = x - edad * 0.75; n += Math.exp((-d * d) / 1100) * 0.8; }
        n = Math.min(1, n * (0.5 + this.fuerza));
        grupos[Math.min(7, Math.floor(n * 8))].push([x, piso - o * alza, 0.55 + z * 0.95 + n * 0.9]);
      }
    }
    this.x.clearRect(0, 0, w, h);
    // De gris a naranja según lo alto de la cresta.
    grupos.forEach((l, i) => { const s = i / 7; this.puntos(l, `rgba(${163 + Math.floor(77 * s)},${163 - Math.floor(109 * s)},${163 - Math.floor(153 * s)},${0.4 + s * 0.55})`); });
  }
}

/* ---------- El piso del mapa ---------- */

/** Aire alrededor de la cara y de cada área, en píxeles. */
const [AIRE_CENTRO, AIRE_NODO] = [86, 34];
const VIAJE_MS = 1500;

/** Puntos que salen del centro hacia cada área. Donde piden ayuda, el piso avisa. */
export class Campo extends Lienzo {
  pensando = false;
  private nodos: Nodo[] = [];
  private piso: [x: number, y: number, lejos: number][] = [];
  private hilos: {puntos: [number, number][]; recorrido: number[]; largo: number}[] = [];
  private chispas: {i: number; vuelve: boolean; en: number}[] = [];
  private k = 0;
  constructor(lienzo: HTMLCanvasElement, private readonly centro: [number, number]) { super(lienzo); }

  ponerNodos(nodos: Nodo[]) { this.nodos = nodos; this.alMedir(); this.sucio = true; }
  /** Algo acaba de pasar en un área: viaja al centro, o sale de él si lo hizo Torre. */
  chispa(i: number, vuelve: boolean, espera: number) { this.chispas.push({i, vuelve, en: performance.now() + espera}); }

  protected alMedir() {
    const {ancho: w, alto: h} = this;
    if (!w) return;
    const [cx, cy] = [w * this.centro[0], h * this.centro[1]];
    const s = 15;
    this.piso = [];
    for (let y = s / 2; y < h; y += s) for (let x = s / 2; x < w; x += s) this.piso.push([x, y, Math.hypot(x - cx, (y - cy) * 1.35)]);
    this.hilos = this.nodos.map((n) => {
      const [x, y] = [n.x * w, n.y * h];
      const [mx, my] = [cx + (x - cx) * 0.42, y - (y - cy) * 0.12];
      const N = 120;
      const puntos = Array.from({length: N + 1}, (_, i): [number, number] => { const a = i / N; const b = 1 - a; return [b * b * cx + 2 * b * a * mx + a * a * x, b * b * cy + 2 * b * a * my + a * a * y]; });
      const recorrido = [0];
      for (let i = 1; i <= N; i++) recorrido.push(recorrido[i - 1] + Math.hypot(puntos[i][0] - puntos[i - 1][0], puntos[i][1] - puntos[i - 1][1]));
      return {puntos, recorrido, largo: recorrido[N]};
    });
  }

  private en(hilo: Campo['hilos'][number], d: number): [number, number] {
    const i = hilo.recorrido.findIndex((v) => v >= d);
    return hilo.puntos[i < 0 ? hilo.puntos.length - 1 : i];
  }

  pintar(t: number, paso: number, quieto: boolean) {
    const {ancho: w, alto: h, nodos} = this;
    if (!quieto) this.k += paso * (this.pensando ? 3.4 : 1);
    const grises: Punto[][] = Array.from({length: 6}, () => []);
    const naranjas: Punto[][] = Array.from({length: 6}, () => []);
    const ayudas = nodos.filter((n) => n.luz === 'ayuda').map((n) => [n.x * w, n.y * h]);
    const alcance = Math.max(w, h) * 0.55;
    for (const [x, y, d] of this.piso) {
      if (d < AIRE_CENTRO + 6) continue;
      const ola = Math.max(0, Math.sin(d * 0.028 - this.k * 1.5)) ** 4 * Math.max(0, 1 - d / alcance);
      let aviso = 0;
      for (const [ax, ay] of ayudas) { const r = Math.hypot(x - ax, y - ay); if (r < 104 && r > 28) aviso = Math.max(aviso, (0.25 + 0.75 * Math.max(0, Math.sin(r * 0.09 - this.k * 2.6))) * (1 - r / 104)); }
      if (aviso > 0.08) naranjas[Math.min(5, Math.floor(aviso * 6))].push([x, y, 1.1 + aviso * 1.7]);
      else grises[Math.min(5, Math.floor(ola * 6))].push([x, y, 1 + ola * 1.1]);
    }
    this.x.clearRect(0, 0, w, h);
    grises.forEach((l, i) => this.puntos(l, `rgba(${150 - i * 18},${150 - i * 18},${150 - i * 18},${0.3 + i * 0.1})`));
    naranjas.forEach((l, i) => this.puntos(l, `rgba(240,54,10,${0.25 + i * 0.14})`));
    this.hilos.forEach((hilo, i) => {
      const luz = nodos[i]?.luz;
      const sep = 9;
      const l: Punto[] = [];
      // Lo que se pide va hacia la persona; lo que está en marcha vuelve a Torre.
      for (let d = (((this.k * (luz === 'ayuda' ? 20 : luz === 'curso' ? -8 : 0)) % sep) + sep) % sep; d < hilo.largo - AIRE_CENTRO - AIRE_NODO; d += sep) l.push([...this.en(hilo, hilo.largo - d - AIRE_NODO), luz === 'ayuda' ? 1.7 : 1.25]);
      this.puntos(l, luz === 'ayuda' ? 'rgba(240,54,10,.95)' : luz === 'curso' ? 'rgba(82,82,82,.6)' : 'rgba(82,82,82,.22)');
    });
    this.chispas = this.chispas.filter((c) => t - c.en < VIAJE_MS && this.hilos[c.i]);
    for (const c of this.chispas) {
      if (t < c.en) continue;
      const hilo = this.hilos[c.i];
      const a = 1 - (1 - (t - c.en) / VIAJE_MS) ** 2;
      const tramo = hilo.largo - AIRE_CENTRO - AIRE_NODO;
      this.puntos(Array.from({length: 6}, (_, j): Punto => { const q = Math.max(0, a - j * 0.022); return [...this.en(hilo, c.vuelve ? hilo.largo - AIRE_NODO - tramo * q : AIRE_CENTRO + tramo * q), 3.6 - j * 0.5]; }), '#171717');
    }
  }
}
