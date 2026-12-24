'use client';

import {useEffect, useRef} from 'react';
import {iconoDeArea} from '@/componentes/area.tsx';
import {Ser} from '@/componentes/ser.tsx';
import {Campo} from '@/lib/puntos.ts';

/** Las áreas alrededor de Torre: [área, distancia al centro en %, ángulo]. */
const ORBITA: [string, number, number][] = [
  ['recepcion', 27, -70], ['cocina', 27, 45], ['limpieza', 27, 170],
  ['habitaciones', 37, -20], ['restaurante', 37, 85], ['lavanderia', 37, 130], ['montaje', 37, -140],
  ['bodega', 46, 20], ['audio', 45, -100], ['mantenimiento', 46, -47], ['cobranza', 45, 108],
];
const LUGARES = ORBITA.map(([area, r, g]) => ({area, x: 0.5 + (r / 100) * Math.cos((g * Math.PI) / 180), y: 0.5 + (r / 100) * Math.sin((g * Math.PI) / 180)}));

/** Lo que se ve al lado de la puerta en pantalla grande: Torre en medio, conectada con cada área. */
export function Bienvenida() {
  const lienzo = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = new Campo(lienzo.current!, [0.5, 0.5]);
    c.ponerNodos(LUGARES.map(({x, y}) => ({x, y, luz: 'curso'})));
    return () => c.quitar();
  }, []);
  return (
    <div className="hidden border-r border-linea p-10 lg:flex lg:flex-col lg:justify-between">
      <p className="text-[2.75rem] leading-[1.08] tracking-[-0.045em]">Todas las áreas.<br />Un solo lugar.</p>
      <div className="relative mx-auto aspect-square w-full max-w-[36rem]" aria-hidden>
        <canvas ref={lienzo} className="campo-vivo" />
        <span className="absolute top-1/2 left-1/2 -translate-1/2"><Ser className="size-[7.5rem]" /></span>
        {LUGARES.map(({area, x, y}) => { const Icono = iconoDeArea(area); return <span key={area} className="nodo-disco !absolute !mb-0 -translate-1/2" style={{left: `${x * 100}%`, top: `${y * 100}%`}}><Icono size={23} /></span>; })}
      </div>
    </div>
  );
}
