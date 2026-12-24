'use client';

import {useEffect, useRef, useSyncExternalStore} from 'react';
import {Cara, estaQuieto, oirQuieto, Onda as LaOnda, ponQuieto, type Humor, type Medida} from '@/lib/puntos.ts';

/** Cómo está Torre. Sale de lo que pasa de verdad: nunca se pone alegre o alarmada por adorno. */
export type EstadoSer = 'calma' | 'atento' | 'alerta' | 'pensando' | 'hablando' | 'celebra' | 'duerme';

const HUMOR: Record<EstadoSer, Humor> = {calma: 'bien', atento: 'bien', alerta: 'apuro', pensando: 'piensa', hablando: 'bien', celebra: 'feliz', duerme: 'duerme'};
/** Qué tan rápido gira su aro. */
const GIRO: Record<EstadoSer, number> = {calma: 1, atento: 1.8, alerta: 2.6, pensando: 6, hablando: 2.2, celebra: 2.2, duerme: 0};

/** Torre en persona: una cara de luces dentro de un aro. Mira lo que tocas y su ánimo dice cómo va todo. */
export function Ser({estado = 'calma', medida = null, className = 'size-28'}: {estado?: EstadoSer; /** Lo que la persona va contando se llena en su boca. */ medida?: Medida | null; className?: string}) {
  const caja = useRef<HTMLSpanElement>(null);
  const lienzo = useRef<HTMLCanvasElement>(null);
  const cara = useRef<Cara>(null);

  useEffect(() => {
    const c = new Cara(lienzo.current!);
    cara.current = c;
    return () => c.quitar();
  }, []);
  useEffect(() => {
    cara.current!.poner(HUMOR[estado]);
    cara.current!.puedeDormir = estado === 'calma';
    for (const i of caja.current!.querySelectorAll('i')) for (const a of i.getAnimations()) a.updatePlaybackRate(GIRO[estado]);
  }, [estado]);
  useEffect(() => cara.current!.contar(medida), [medida?.n, medida?.poco]);

  return (
    <span ref={caja} className={`ser shrink-0 ${className}`} data-estado={estado} aria-hidden>
      <span className="ser-luz"><i /></span>
      <span className="ser-aro"><i /></span>
      <span className="ser-cabeza"><canvas ref={lienzo} /></span>
    </span>
  );
}

/** Los puntos detrás de lo que dice. Corren mientras piensa y una cresta los recorre cuando habla. */
export function Onda({pensando = false, dice, className = ''}: {pensando?: boolean; dice: string; className?: string}) {
  const lienzo = useRef<HTMLCanvasElement>(null);
  const onda = useRef<LaOnda>(null);
  useEffect(() => {
    const o = new LaOnda(lienzo.current!);
    onda.current = o;
    return () => o.quitar();
  }, []);
  useEffect(() => { onda.current!.pensando = pensando; }, [pensando]);
  useEffect(() => onda.current!.avisar(), [dice]);
  return <canvas ref={lienzo} className={`onda ${className}`} aria-hidden />;
}

/** Lo que dice, palabra por palabra. Si el texto cambia, lo vuelve a decir. */
export function Dicho({texto, className = ''}: {texto: string; className?: string}) {
  const palabras = texto.split(' ');
  const cada = Math.min(26, 520 / palabras.length);
  return (
    <span key={texto} className={className}>
      <span className="sr-only">{texto}</span>
      <span className="dicho" aria-hidden>{palabras.map((p, i) => <span key={i} style={{animationDelay: `${Math.round(i * cada)}ms`}}>{p} </span>)}</span>
    </span>
  );
}

/** A quien le molesta el movimiento lo apaga aquí, y se recuerda en su equipo. Si el aparato ya lo pide, no hay nada que elegir. */
export function Movimiento({className = ''}: {className?: string}) {
  const quieto = useSyncExternalStore(oirQuieto, () => document.documentElement.hasAttribute('data-quieto'), () => false);
  const deSiempre = useSyncExternalStore(oirQuieto, () => estaQuieto() && !document.documentElement.hasAttribute('data-quieto'), () => false);
  if (deSiempre) return null;
  return <button type="button" className={`quieto ${className}`} onClick={() => ponQuieto(!quieto)}>{quieto ? 'Activar movimiento' : 'Quitar movimiento'}</button>;
}
