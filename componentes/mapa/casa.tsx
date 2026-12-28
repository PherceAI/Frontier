'use client';

import Link from 'next/link';
import {useCallback, useEffect, useLayoutEffect, useRef, useState} from 'react';
import type {Alguien} from '@/nucleo/consultas.ts';
import type {Presente, ZonaViva} from '@/nucleo/mapa.ts';
import {ArrowLeftIcon, CaretDownIcon, MinusIcon, PlusIcon} from '../iconos.ts';
import type {AreaElegible} from '../orden.tsx';
import {Avatar} from '../ui.tsx';
import type {Motor, Vista} from './motor.ts';
import {Lista, Zona} from './panel.tsx';

export interface DeLaCasa {nombre: string; zonas: ZonaViva[]; fuera: Presente[]; gente: Alguien[]; areas: AreaElegible[]; zona: string; ahora: Date}

const PIDE = (z: ZonaViva) => z.nivel === 'naranja' || z.nivel === 'rojo';
interface Logro {id: string; clave: string; objeto: string; texto: string}

/** Reparte etiquetas en una columna: cada una cerca de lo suyo y sin que se tapen. */
function repartir(lista: {y: number; alto: number}[], desde: number, hasta: number): number[] {
  const orden = lista.map((_, i) => i).sort((a, b) => lista[a].y - lista[b].y);
  const ys = lista.map((x) => x.y);
  let piso = desde;
  for (const i of orden) { ys[i] = Math.max(ys[i], piso); piso = ys[i] + lista[i].alto + 6; }
  let techo = hasta;
  for (const i of [...orden].reverse()) { ys[i] = Math.min(ys[i], techo - lista[i].alto); techo = ys[i] - 6; }
  return ys;
}

/** El edificio en vivo. Lo que se ve sale de las tareas: nada se mueve si nadie hizo algo. */
export function Casa({nombre, zonas, fuera, gente, areas, zona, ahora}: DeLaCasa) {
  const caja = useRef<HTMLDivElement>(null);
  const lona = useRef<HTMLCanvasElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const motor = useRef<Motor | null>(null);
  const datos = useRef({zonas, vista: 'fuera' as Vista});
  const etiquetas = useRef(new Map<string, HTMLElement>());
  const hilos = useRef(new Map<string, SVGGElement>());
  const [vista, setVista] = useState<Vista>('fuera');
  const [lista, setLista] = useState(false);
  const [elegida, setElegida] = useState<string | null>(null);
  const [estado, setEstado] = useState<'carga' | 'listo' | 'sin'>('carga');
  const [logros, setLogros] = useState<Logro[]>([]);
  const antes = useRef<ZonaViva[]>(zonas);
  datos.current = {zonas, vista};
  const actual = zonas.find((z) => z.clave === vista) ?? null;
  const poner = (clave: string) => (el: HTMLElement | null) => { if (el) etiquetas.current.set(clave, el); else etiquetas.current.delete(clave); };

  /** Lleva cada nombre, persona y aviso a su punto. Corre en cada cuadro que se mueve, sin pasar por React. */
  const colocar = useCallback(() => {
    const m = motor.current;
    const c = caja.current;
    if (!m || !c) return;
    const {zonas: zs, vista: v} = datos.current;
    const [W, H] = [c.clientWidth, c.clientHeight];
    const p = panel.current?.getBoundingClientRect();
    const ancha = W >= 1024;
    const [limD, limB] = ancha ? [W - (p?.width ?? 0) - 28, H - 12] : [W - 8, H - (p?.height ?? 0) - 8];
    const mover = (el: HTMLElement, x: number, y: number) => { el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`; };
    if (v === 'abierta') {
      const marcos = zs.map((z) => ({z, m: m.marco(z.clave), el: etiquetas.current.get(`z:${z.clave}`)})).filter((x) => x.m && x.el);
      const [min, max] = [Math.min(...marcos.map((x) => x.m!.izq)), Math.max(...marcos.map((x) => x.m!.der))];
      const medio = min + (max - min) * 0.44;
      for (const lado of [-1, 1]) {
        const suyas = marcos.filter((x) => (x.m!.x < medio ? -1 : 1) === lado).map((x) => ({...x, w: x.el!.offsetWidth, alto: x.el!.offsetHeight}));
        const ys = repartir(suyas.map((x) => ({y: x.m!.y - x.alto / 2, alto: x.alto})), 64, limB);
        suyas.forEach((x, i) => {
          const px = lado < 0 ? Math.max(8, Math.min(x.m!.izq - 18, x.m!.x - 26) - x.w) : Math.min(limD - x.w, Math.max(x.m!.der + 18, x.m!.x + 26));
          mover(x.el!, px, ys[i]);
          const g = hilos.current.get(x.z.clave);
          if (!g) return;
          const [linea, punto] = [g.children[0], g.children[1]];
          for (const [k, val] of [['x1', lado < 0 ? px + x.w : px], ['y1', ys[i] + x.alto / 2], ['x2', x.m!.x], ['y2', x.m!.y]] as [string, number][]) linea.setAttribute(k, val.toFixed(1));
          punto.setAttribute('cx', x.m!.x.toFixed(1));
          punto.setAttribute('cy', x.m!.y.toFixed(1));
        });
      }
    }
    for (const [clave, el] of etiquetas.current) {
      const [que, a, b] = clave.split(':');
      if (que === 'p') {
        const q = m.persona(a);
        const seVe = q && (v === 'abierta' || (v !== 'fuera' && (q.clave === v || q.andando)));
        el.style.opacity = seVe ? '1' : '0';
        el.dataset.anda = String(Boolean(q?.andando));
        if (q) mover(el, q.x, q.y);
      } else if (que === 'c' || que === 'l') {
        const q = m.ancla(a, b);
        if (q) mover(el, Math.min(Math.max(q.x, 74), limD - 60), Math.max(q.y, 104));
      }
    }
  }, []);

  // El motor se carga aparte: la pantalla sale enseguida y el dibujo llega después.
  useEffect(() => {
    let sigue = true;
    let quitar = () => {};
    void import('./motor.ts').then(({Motor}) => {
      if (!sigue || !lona.current || !caja.current) return;
      const m = new Motor(lona.current);
      motor.current = m;
      m.alPintar = colocar;
      m.alCaer = () => setEstado('sin');
      const calma = matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.hasAttribute('data-quieto');
      m.aquietar(calma);
      m.poner(datos.current.zonas, nombre);
      const medir = () => {
        const c = caja.current!;
        const p = panel.current?.getBoundingClientRect();
        const ancha = c.clientWidth >= 1024;
        const v = datos.current.vista;
        const lados = ancha && v === 'abierta' ? 170 : 14;
        m.medir(c.clientWidth, c.clientHeight, {arriba: v === 'fuera' ? 30 : 74, abajo: ancha ? 28 : (p?.height ?? 0) + 14, izq: ancha || v !== 'abierta' ? lados : 66, der: ancha ? (p?.width ?? 0) + 28 + lados : v === 'abierta' ? 26 : lados});
      };
      const ro = new ResizeObserver(medir);
      ro.observe(caja.current);
      if (panel.current) ro.observe(panel.current);
      medir();
      setEstado('listo');
      // Primero se ve por fuera, y enseguida se abre.
      const id = setTimeout(() => setVista((v) => (v === 'fuera' ? 'abierta' : v)), calma ? 0 : 1500);
      quitar = () => { clearTimeout(id); ro.disconnect(); m.dispose(); motor.current = null; };
      if (process.env.NODE_ENV !== 'production') (window as unknown as {mapa?: Motor}).mapa = m;
    }).catch(() => sigue && setEstado('sin'));
    return () => { sigue = false; quitar(); };
  }, [colocar, nombre]);

  useEffect(() => { motor.current?.ir(vista); setElegida(null); setLista(false); }, [vista]);
  useEffect(() => {
    motor.current?.poner(zonas, nombre);
    // Lo que alguien acaba de dejar se anuncia en su sitio, una vez.
    const nuevos = zonas.flatMap((z) => z.cosas.filter((c) => c.objeto && c.estado === 'listo' && antes.current.find((a) => a.clave === z.clave)?.cosas.some((a) => a.tareaId === c.tareaId && a.estado !== 'listo')).map((c): Logro => ({id: `${c.tareaId}${Date.now()}`, clave: z.clave, objeto: c.objeto!, texto: c.quien ? `${c.nombre}: lo dejó ${c.quien.split(' ')[0]}` : `${c.nombre}: listo`})));
    antes.current = zonas;
    if (!nuevos.length) return;
    setLogros((l) => [...l, ...nuevos]);
    setTimeout(() => setLogros((l) => l.filter((x) => !nuevos.includes(x))), 5200);
  }, [zonas, nombre]);
  useLayoutEffect(colocar);

  // Un dedo gira, dos acercan y mueven, un toque entra.
  const dedos = useRef(new Map<number, {x: number; y: number}>());
  const toque = useRef<{x: number; y: number; t: number} | null>(null);
  const bajar = (e: React.PointerEvent) => { e.currentTarget.setPointerCapture(e.pointerId); dedos.current.set(e.pointerId, {x: e.clientX, y: e.clientY}); toque.current = dedos.current.size === 1 ? {x: e.clientX, y: e.clientY, t: e.timeStamp} : null; };
  const arrastrar = (e: React.PointerEvent) => {
    const a = dedos.current.get(e.pointerId);
    const m = motor.current;
    if (!a || !m) return;
    const b = {x: e.clientX, y: e.clientY};
    if (toque.current && Math.hypot(b.x - toque.current.x, b.y - toque.current.y) > 7) toque.current = null;
    if (toque.current) return;
    if (dedos.current.size === 2) {
      const otro = [...dedos.current].find(([id]) => id !== e.pointerId)![1];
      const [d0, d1] = [Math.hypot(a.x - otro.x, a.y - otro.y), Math.hypot(b.x - otro.x, b.y - otro.y)];
      if (d0 > 10) m.acercar(d1 / d0);
      m.mover((b.x - a.x) / 2, (b.y - a.y) / 2);
    } else if (e.buttons === 2 || e.shiftKey) m.mover(b.x - a.x, b.y - a.y);
    else m.girar(b.x - a.x, b.y - a.y);
    dedos.current.set(e.pointerId, b);
  };
  const soltar = (e: React.PointerEvent) => {
    dedos.current.delete(e.pointerId);
    const t = toque.current;
    toque.current = null;
    if (!t || e.type !== 'pointerup' || e.timeStamp - t.t > 500) return;
    if (vista === 'fuera') { setVista('abierta'); return; }
    const r = e.currentTarget.getBoundingClientRect();
    const clave = motor.current?.tocada(e.clientX - r.left, e.clientY - r.top);
    if (clave && clave !== vista) setVista(clave);
  };
  useEffect(() => {
    const c = lona.current;
    if (!c) return;
    const rueda = (e: WheelEvent) => { e.preventDefault(); motor.current?.acercar(Math.exp(-e.deltaY * 0.0012)); };
    c.addEventListener('wheel', rueda, {passive: false});
    return () => c.removeEventListener('wheel', rueda);
  }, []);
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape' && actual) setVista('abierta'); };
    addEventListener('keydown', tecla);
    return () => removeEventListener('keydown', tecla);
  }, [actual]);

  const personas = zonas.flatMap((z) => z.gente.map((g) => ({g, z})));
  const deAqui = (actual?.cosas ?? []).filter((c) => c.objeto && (c.estado === 'falta' || c.estado === 'camino'));
  const comun = {gente, areas, zona, ahora};
  const titulo = actual?.nombre ?? nombre;

  return (
    <div ref={caja} className="oro casa">
      <canvas ref={lona} aria-hidden onPointerDown={bajar} onPointerMove={arrastrar} onPointerUp={soltar} onPointerCancel={soltar} onContextMenu={(e) => e.preventDefault()} data-lista={estado === 'listo' || undefined} />
      {vista === 'abierta' && (
        <svg className="casa-hilos" aria-hidden>{zonas.map((z) => <g key={z.clave} ref={(el) => { if (el) hilos.current.set(z.clave, el); else hilos.current.delete(z.clave); }} data-pide={PIDE(z) || undefined}><line /><circle r="3" /></g>)}</svg>
      )}

      {personas.map(({g, z}) => (
        <div key={g.id} ref={poner(`p:${g.id}`)} className="casa-persona" data-cerca={actual ? '' : undefined} data-hace={g.hace ? '' : undefined}>
          <span className="casa-cara"><Avatar nombre={g.nombre} className={actual ? 'size-8 text-[0.6875rem]' : 'size-6 text-[0.5625rem]'} />{actual?.clave === z.clave && <span className="casa-nombre"><b>{g.nombre.split(' ')[0]}</b>{g.hace && <span>{g.hace}</span>}</span>}</span>
        </div>
      ))}
      {vista === 'abierta' && zonas.map((z) => (
        <button key={z.clave} type="button" ref={poner(`z:${z.clave}`)} className="casa-zona" data-pide={PIDE(z) || undefined} data-vacia={!z.nivel || undefined} onClick={() => setVista(z.clave)}>
          <b>{z.nombre}</b><span>{z.dice}</span>
        </button>
      ))}
      {deAqui.map((c) => <button key={c.tareaId} type="button" ref={poner(`c:${vista}:${c.objeto}`)} className="casa-falta" data-estado={c.estado} aria-pressed={elegida === c.tareaId} onClick={() => setElegida(c.tareaId)}><b>{c.nombre}</b><span>{c.dice}</span></button>)}
      {logros.filter((l) => l.clave === vista).map((l) => <p key={l.id} ref={poner(`l:${l.clave}:${l.objeto}`)} className="casa-logro">{l.texto}</p>)}
      <p className="sr-only" aria-live="polite">{logros.at(-1)?.texto}</p>

      <div className="casa-barra">
        {actual ? <button type="button" className="casa-boton" onClick={() => setVista('abierta')}><ArrowLeftIcon size={17} aria-hidden /> {nombre}</button>
          : <Link href="/torre" className="casa-boton"><ArrowLeftIcon size={17} aria-hidden /> Torre</Link>}
        {!actual && estado === 'listo' && <button type="button" className="casa-boton" onClick={() => setVista(vista === 'fuera' ? 'abierta' : 'fuera')}>{vista === 'fuera' ? 'Abrir' : 'Ver por fuera'}</button>}
      </div>
      {estado === 'listo' && <div className="casa-lupa" aria-hidden><button type="button" tabIndex={-1} onClick={() => motor.current?.acercar(1.35)}><PlusIcon size={16} /></button><button type="button" tabIndex={-1} onClick={() => motor.current?.acercar(1 / 1.35)}><MinusIcon size={16} /></button></div>}

      <section ref={panel} aria-label={titulo} className="casa-panel" data-cerrado={(!actual && !lista) || undefined}>
        {actual ? <Zona key={actual.clave} z={actual} elegida={elegida} elegir={setElegida} {...comun} />
          : (
            <>
              <button type="button" className="casa-asa" aria-expanded={lista} onClick={() => setLista(!lista)}><span className="min-w-0"><b>{nombre}</b><span>{resumen(zonas)}</span></span><CaretDownIcon size={16} className={lista ? '' : 'rotate-180'} aria-hidden /></button>
              <Lista nombre={nombre} resumen={resumen(zonas)} zonas={zonas} fuera={fuera} entrar={setVista} />
            </>
          )}
        {estado === 'sin' && <p className="mt-3 text-[0.8125rem] text-tinta-2">Este equipo no puede dibujar el edificio. Todo lo demás funciona desde aquí.</p>}
      </section>
    </div>
  );
}

function resumen(zonas: ZonaViva[]): string {
  const piden = zonas.filter(PIDE).length;
  const eventos = zonas.filter((z) => z.evento).length;
  const hay = eventos === 0 ? 'Sin eventos por montar' : eventos === 1 ? '1 evento por montar' : `${eventos} eventos por montar`;
  return piden ? `${hay}. ${piden === 1 ? '1 zona te necesita' : `${piden} zonas te necesitan`}` : `${hay}. Todo en orden`;
}
