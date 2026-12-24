'use client';

import {useEffect, useRef, useState} from 'react';
import type {Parte} from '@/nucleo/parte.ts';
import {nivelOperacion, type Nivel} from '@/nucleo/semaforo.ts';
import {iconoDeArea, tono} from '../area.tsx';

export type AreaViva = Parte['areas'][number];
const ANCHO = 1000;
const ALTO = 584;
const [CX, CY] = [ANCHO / 2, ALTO / 2 - 16];
const [RX, RY] = [415, 220];
/** Cuántos de los últimos movimientos se recorren al abrir la pantalla. */
const REPASO = 5;

interface Movimiento {id: number; areaClave: string | null; solo: boolean}

/** Los puntos van repartidos a la misma distancia sobre el óvalo, no al mismo ángulo: así no se amontonan a los lados. */
function repartir(n: number): [number, number][] {
  const pasos = 720;
  const en = (i: number): [number, number] => { const a = (i / pasos) * 2 * Math.PI - Math.PI / 2; return [CX + RX * Math.cos(a), CY + RY * Math.sin(a)]; };
  const largo = [0];
  for (let i = 1; i <= pasos; i++) { const [a, b] = [en(i - 1), en(i)]; largo.push(largo[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  return Array.from({length: n}, (_, k) => en(largo.findIndex((l) => l >= (k / n) * largo[pasos])));
}

const hilo = ([x, y]: [number, number]) => `M${CX} ${CY}Q${(CX + (x - CX) * 0.42).toFixed(0)} ${(y - (y - CY) * 0.12).toFixed(0)} ${x.toFixed(0)} ${y.toFixed(0)}`;

export const estadoDeArea = (a: AreaViva, ahora: Date): {luz: Nivel | null; texto: string} => {
  const tarde = a.luces.filter((l) => l.venceEn < ahora).length;
  const ayuda = a.luces.filter((l) => l.estado === 'bloqueada').length;
  const nivel = nivelOperacion(a.luces.map((l) => l.nivel));
  // Lo que está en marcha y a tiempo es luz verde: el amarillo se guarda para lo que nadie ha tomado.
  const luz = !a.luces.length ? null : nivel === 'amarillo' && a.luces.every((l) => l.confirmada) ? 'verde' : nivel;
  return {luz, texto: ayuda ? 'Pide ayuda' : tarde ? `${tarde} ${tarde === 1 ? 'atrasada' : 'atrasadas'}` : a.luces.length ? `${a.luces.length} en curso` : 'Al día'};
};

/** La casa entera alrededor de Torre. Cada chispa que recorre un hilo es algo que acaba de pasar de verdad. */
export function Mapa({areas, movimientos, ahora, alElegir, children}: {areas: AreaViva[]; movimientos: Movimiento[]; ahora: Date; alElegir: (a: AreaViva) => void; children: React.ReactNode}) {
  const puntos = repartir(areas.length);
  const [chispas, setChispas] = useState<{id: number; d: string; vuelve: boolean; espera: number; clave: string}[]>([]);
  const visto = useRef<number | null>(null);

  useEffect(() => {
    if (!movimientos.length) return;
    const mayor = Math.max(...movimientos.map((m) => m.id));
    const antes = visto.current;
    visto.current = mayor;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const nuevos = movimientos.filter((m) => m.areaClave && (antes === null || m.id > antes)).slice(0, REPASO).reverse();
    if (!nuevos.length) return;
    setChispas(nuevos.flatMap((m, i) => {
      const k = areas.findIndex((a) => a.clave === m.areaClave);
      return k < 0 ? [] : [{id: m.id, d: hilo(puntos[k]), vuelve: !m.solo, espera: i * 0.9, clave: m.areaClave!}];
    }));
    const id = setTimeout(() => setChispas([]), nuevos.length * 900 + 2600);
    return () => clearTimeout(id);
    // Solo cuando llega algo nuevo: las posiciones no cambian entre una vuelta y otra.
  }, [movimientos[0]?.id]);

  return (
    <div className="relative mx-auto w-full" style={{aspectRatio: `${ANCHO} / ${ALTO}`}}>
      <div className="trama pointer-events-none absolute inset-0" aria-hidden />
      <svg viewBox={`0 0 ${ANCHO} ${ALTO}`} className="pointer-events-none absolute inset-0 size-full" aria-hidden>
        {[0.42, 0.7, 1].map((k) => <ellipse key={k} cx={CX} cy={CY} rx={RX * k} ry={RY * k} fill="none" stroke="var(--color-linea)" strokeWidth="1" />)}
        {areas.map((a, i) => {
          const {luz} = estadoDeArea(a, ahora);
          return <g key={a.clave}><path d={hilo(puntos[i])} className="hilo" />{luz && <path d={hilo(puntos[i])} className="hilo hilo-vivo" data-luz={luz} />}</g>;
        })}
        {chispas.map((c) => (
          <g key={c.id} fill="#d6ffe9">
            <circle r="4.5" opacity="0">
              <animateMotion dur="1.5s" begin={`${c.espera}s`} fill="freeze" path={c.d} keyPoints={c.vuelve ? '1;0' : '0;1'} keyTimes="0;1" calcMode="linear" />
              <animate attributeName="opacity" values="0;1;1;0" keyTimes="0;0.1;0.85;1" dur="1.5s" begin={`${c.espera}s`} fill="freeze" />
            </circle>
          </g>
        ))}
      </svg>
      <div className="absolute" style={{left: `${(CX / ANCHO) * 100}%`, top: `${(CY / ALTO) * 100}%`, translate: '-50% -50%'}}>{children}</div>
      <ul>
        {areas.map((a, i) => {
          const {luz, texto} = estadoDeArea(a, ahora);
          const Icono = iconoDeArea(a.clave);
          const [x, y] = puntos[i];
          return (
            <li key={a.clave}>
              <button type="button" onClick={() => alElegir(a)} style={{...tono(a.clave), left: `${(x / ANCHO) * 100}%`, top: `${(y / ALTO) * 100}%`}} data-luz={luz ?? undefined} data-vacio={a.enTurno.length ? undefined : ''}
                className="tono nodo" aria-label={`${a.nombre}: ${texto}. ${a.enTurno.length ? `En turno, ${a.enTurno.join(', ')}` : 'Nadie en turno'}`}>
                <span className="nodo-disco"><Icono size={24} aria-hidden />{a.luces.length > 0 && <span className="absolute -top-0.5 -right-0.5 flex size-5 items-center justify-center rounded-full bg-(--luz) text-xs font-medium text-[#06100c]" aria-hidden>{Math.min(a.luces.length, 99)}</span>}</span>
                <span className="nodo-nombre"><span className="block text-[0.8125rem] leading-tight font-medium">{a.nombre}</span>
                <span className={`mt-0.5 block text-xs leading-tight ${luz === 'rojo' ? 'text-rojo-tinta' : luz === 'naranja' ? 'text-naranja-tinta' : 'text-tinta-3'}`}>{luz === 'rojo' || luz === 'naranja' ? texto : a.enTurno.length ? a.enTurno.map((n) => n.split(' ')[0]).slice(0, 2).join(', ') + (a.enTurno.length > 2 ? ` y ${a.enTurno.length - 2}` : '') : 'Nadie en turno'}</span></span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** En el teléfono, las mismas áreas como un tablero que cabe con el pulgar. */
export function Tablerito({areas, ahora, alElegir}: {areas: AreaViva[]; ahora: Date; alElegir: (a: AreaViva) => void}) {
  return (
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {areas.map((a) => {
        const {luz, texto} = estadoDeArea(a, ahora);
        const Icono = iconoDeArea(a.clave);
        return (
          <li key={a.clave}>
            <button type="button" onClick={() => alElegir(a)} style={tono(a.clave)} data-luz={luz ?? undefined} data-vacio={a.enTurno.length ? undefined : ''} className="tono nodo !static w-full !translate-none grid-cols-[auto_minmax(0,1fr)] !justify-items-start gap-x-2.5 bg-papel p-2.5 !text-left">
              <span className="nodo-disco row-span-2 !size-10"><Icono size={19} aria-hidden /></span>
              <span className="w-full self-end truncate text-[0.8125rem] leading-tight font-medium">{a.nombre}</span>
              <span className={`w-full truncate text-xs leading-tight ${luz === 'rojo' ? 'text-rojo-tinta' : luz === 'naranja' ? 'text-naranja-tinta' : 'text-tinta-3'}`}>{a.luces.length ? texto : a.enTurno.length ? a.enTurno.map((n) => n.split(' ')[0]).join(', ') : 'Nadie en turno'}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
