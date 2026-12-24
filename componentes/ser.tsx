'use client';

import {useEffect, useId, useRef} from 'react';

/** Cómo está Torre. Sale de lo que pasa de verdad: nunca se pone alegre o alarmada por adorno. */
export type EstadoSer = 'calma' | 'atento' | 'alerta' | 'pensando' | 'hablando' | 'celebra' | 'duerme';

const ALCANCE = 7;

/** Torre en persona: un visor oscuro con dos luces por ojos. Parpadea, mira hacia donde estás y su luz dice cómo va todo. */
export function Ser({estado = 'calma', className = 'size-28', aros = true}: {estado?: EstadoSer; className?: string; aros?: boolean}) {
  const id = useId();
  const caja = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const mirar = (x: number, y: number) => { caja.current?.style.setProperty('--mx', `${x.toFixed(1)}px`); caja.current?.style.setProperty('--my', `${y.toFixed(1)}px`); };
    let cuadro = 0;
    let ultimo = 0;
    const seguir = (e: PointerEvent) => {
      ultimo = Date.now();
      cancelAnimationFrame(cuadro);
      cuadro = requestAnimationFrame(() => {
        const r = caja.current?.getBoundingClientRect();
        if (!r) return;
        const [dx, dy] = [e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2];
        const lejos = Math.hypot(dx, dy) || 1;
        const cuanto = Math.min(1, lejos / 260) * ALCANCE;
        mirar((dx / lejos) * cuanto, (dy / lejos) * cuanto * 0.7);
      });
    };
    // Si nadie se mueve, de vez en cuando mira alrededor.
    const reloj = setInterval(() => { if (Date.now() - ultimo > 3000) mirar(Math.random() < 0.45 ? 0 : (Math.random() * 2 - 1) * ALCANCE, (Math.random() * 2 - 1) * 2.5); }, 2600);
    addEventListener('pointermove', seguir, {passive: true});
    addEventListener('pointerdown', seguir, {passive: true});
    return () => { clearInterval(reloj); cancelAnimationFrame(cuadro); removeEventListener('pointermove', seguir); removeEventListener('pointerdown', seguir); };
  }, []);

  return (
    <span ref={caja} className={`ser shrink-0 ${className}`} data-estado={estado} aria-hidden>
      <svg viewBox="0 0 160 160">
        <defs>
          <radialGradient id={`${id}h`}><stop offset="0" stopColor="currentColor" stopOpacity="0.75" /><stop offset="0.55" stopColor="currentColor" stopOpacity="0.2" /><stop offset="1" stopColor="currentColor" stopOpacity="0" /></radialGradient>
          <linearGradient id={`${id}c`} x1="0" y1="0" x2="0.4" y2="1"><stop offset="0" stopColor="#2c6650" /><stop offset="0.4" stopColor="#123327" /><stop offset="1" stopColor="#07150f" /></linearGradient>
          <linearGradient id={`${id}v`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#0a1a13" /><stop offset="1" stopColor="#020705" /></linearGradient>
          <linearGradient id={`${id}b`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity="0.32" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
        </defs>
        <circle className="ser-halo" cx="80" cy="84" r="74" fill={`url(#${id}h)`} />
        {aros && (
          <>
            <circle className="ser-aro" cx="80" cy="80" r="75" strokeWidth="1.6" strokeDasharray="62 34 8 34 120 213" />
            <circle className="ser-aro ser-aro-2" cx="80" cy="80" r="68" strokeWidth="1" strokeDasharray="2 7" />
          </>
        )}
        <g className="ser-cuerpo">
          <path d="M80 44V33" stroke="#2c6650" strokeWidth="3.5" strokeLinecap="round" />
          <circle className="ser-antena" cx="80" cy="28.5" r="5" />
          <rect x="30" y="43" width="100" height="78" rx="35" fill={`url(#${id}c)`} />
          <rect x="30.5" y="43.5" width="99" height="77" rx="34.5" fill="none" stroke="currentColor" strokeOpacity="0.38" />
          <rect x="38" y="51" width="84" height="62" rx="28" fill={`url(#${id}v)`} />
          <path d="M50 57.500c6-3.3 52-4.7 60 0 3 1.8 2 6-2 6.2-18 1-37 .9-55 0-4.5-.2-6.2-4.3-3-6.200Z" fill={`url(#${id}b)`} opacity="0.5" />
          <g className="ser-mirada">
            <g className="ser-parpado"><rect className="ser-ojo" x="58" y="70" width="12" height="23" rx="6" /></g>
            <g className="ser-parpado"><rect className="ser-ojo" x="90" y="70" width="12" height="23" rx="6" /></g>
            <path className="ser-feliz" d="M55.5 86q8.5-13 17 0" /><path className="ser-feliz" d="M87.5 86q8.5-13 17 0" />
          </g>
          <g className="ser-voz">{[68, 73.5, 79, 84.5, 90].map((x) => <rect key={x} x={x} y="98.5" width="2.6" height="9" rx="1.3" />)}</g>
        </g>
      </svg>
    </span>
  );
}

/** Lo que dice, palabra por palabra. Si el texto cambia, lo vuelve a decir. */
export function Dicho({texto, className = ''}: {texto: string; className?: string}) {
  return <span key={texto} className={`dicho ${className}`}>{texto.split(' ').map((p, i) => <span key={i} style={{animationDelay: `${Math.min(i * 34, 1300)}ms`}}>{p} </span>)}</span>;
}
