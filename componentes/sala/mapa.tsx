'use client';

import {useEffect, useRef} from 'react';
import {Campo, type Nodo} from '@/lib/puntos.ts';
import type {Parte} from '@/nucleo/parte.ts';
import {nivelOperacion, type Nivel} from '@/nucleo/semaforo.ts';
import {iconoDeArea} from '../area.tsx';

export type AreaViva = Parte['areas'][number];
const ANCHO = 1000;
const ALTO = 584;
const [CX, CY] = [ANCHO / 2, ALTO / 2 - 16];
const [RX, RY] = [415, 220];
/** Cuántos de los últimos movimientos se recorren al abrir la pantalla, y cada cuánto sale uno. */
const [REPASO, CADA_MS] = [5, 900];

export interface Movimiento {id: number; areaClave: string | null; solo: boolean}

/** Los puntos van repartidos a la misma distancia sobre el óvalo, no al mismo ángulo: así no se amontonan a los lados. */
function repartir(n: number): [number, number][] {
  const pasos = 720;
  const en = (i: number): [number, number] => { const a = (i / pasos) * 2 * Math.PI - Math.PI / 2; return [CX + RX * Math.cos(a), CY + RY * Math.sin(a)]; };
  const largo = [0];
  for (let i = 1; i <= pasos; i++) { const [a, b] = [en(i - 1), en(i)]; largo.push(largo[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  return Array.from({length: n}, (_, k) => en(largo.findIndex((l) => l >= (k / n) * largo[pasos])));
}

export const estadoDeArea = (a: AreaViva, ahora: Date): {luz: Nivel | null; texto: string} => {
  const tarde = a.luces.filter((l) => l.venceEn < ahora).length;
  const ayuda = a.luces.filter((l) => l.estado === 'bloqueada').length;
  const nivel = nivelOperacion(a.luces.map((l) => l.nivel));
  // Lo que está en marcha y a tiempo es luz verde: el amarillo se guarda para lo que nadie ha tomado.
  const luz = !a.luces.length ? null : nivel === 'amarillo' && a.luces.every((l) => l.confirmada) ? 'verde' : nivel;
  return {luz, texto: ayuda ? 'Pide ayuda' : tarde ? `${tarde} ${tarde === 1 ? 'atrasada' : 'atrasadas'}` : a.luces.length ? `${a.luces.length} en curso` : 'Al día'};
};
const pideAlgo = (luz: Nivel | null) => luz === 'rojo' || luz === 'naranja';
const colorDe = (luz: Nivel | null) => (luz === 'rojo' ? 'font-medium text-rojo-tinta' : luz === 'naranja' ? 'font-medium text-naranja-tinta' : 'text-tinta-2');
const corto = (nombre: string) => nombre.split(' ')[0];
const quienes = (nombres: string[]) => (nombres.length ? nombres.map(corto).slice(0, 2).join(', ') + (nombres.length > 2 ? ` y ${nombres.length - 2}` : '') : 'Nadie en turno');
const loDeArea = (a: AreaViva, ahora: Date) => { const {luz, texto} = estadoDeArea(a, ahora); return {luz, texto, dicho: `${a.nombre}: ${texto}. ${a.enTurno.length ? `En turno, ${a.enTurno.join(', ')}` : 'Nadie en turno'}`}; };

/** La casa entera alrededor de Torre. Cada chispa que recorre un hilo es algo que acaba de pasar de verdad. */
export function Mapa({areas, movimientos, ahora, pensando, alElegir, children}: {areas: AreaViva[]; movimientos: Movimiento[]; ahora: Date; pensando: boolean; alElegir: (a: AreaViva) => void; children: React.ReactNode}) {
  const puntos = repartir(areas.length);
  const lienzo = useRef<HTMLCanvasElement>(null);
  const campo = useRef<Campo>(null);
  const visto = useRef<number | null>(null);
  const nodos = areas.map((a, i): Nodo => { const {luz} = estadoDeArea(a, ahora); return {x: puntos[i][0] / ANCHO, y: puntos[i][1] / ALTO, luz: pideAlgo(luz) ? 'ayuda' : luz ? 'curso' : 'calma'}; });

  useEffect(() => {
    const c = new Campo(lienzo.current!, [CX / ANCHO, CY / ALTO]);
    campo.current = c;
    return () => { visto.current = null; c.quitar(); };
  }, []);
  useEffect(() => campo.current!.ponerNodos(nodos), [nodos.map((n) => n.luz).join()]);
  useEffect(() => { campo.current!.pensando = pensando; }, [pensando]);
  useEffect(() => {
    const antes = visto.current;
    visto.current = Math.max(0, ...movimientos.map((m) => m.id));
    movimientos.filter((m) => m.areaClave && (antes === null || m.id > antes)).slice(0, REPASO).reverse().forEach((m, i) => {
      const k = areas.findIndex((a) => a.clave === m.areaClave);
      if (k >= 0) campo.current!.chispa(k, !m.solo, i * CADA_MS);
    });
    // Solo cuando llega algo nuevo.
  }, [movimientos[0]?.id]);

  return (
    <div className="relative mx-auto w-full" style={{aspectRatio: `${ANCHO} / ${ALTO}`}}>
      <canvas ref={lienzo} className="campo-vivo" aria-hidden />
      <div className="absolute" style={{left: `${(CX / ANCHO) * 100}%`, top: `${(CY / ALTO) * 100}%`, translate: '-50% -50%'}}>{children}</div>
      <ul>
        {areas.map((a, i) => {
          const {luz, texto, dicho} = loDeArea(a, ahora);
          const Icono = iconoDeArea(a.clave);
          const [x, y] = puntos[i];
          return (
            <li key={a.clave}>
              <button type="button" onClick={() => alElegir(a)} style={{left: `${(x / ANCHO) * 100}%`, top: `${(y / ALTO) * 100}%`}} data-luz={luz ?? undefined} data-vacio={a.enTurno.length ? undefined : ''} className="nodo" aria-label={dicho}>
                <span className="nodo-disco"><Icono size={23} aria-hidden />{a.luces.length > 0 && <span className={`absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-xs font-semibold text-white ${pideAlgo(luz) ? 'bg-marca-boton' : 'bg-tinta'}`} aria-hidden>{Math.min(a.luces.length, 99)}</span>}</span>
                <span className="nodo-nombre">
                  <span className="block text-[0.8125rem] font-medium">{a.nombre}</span>
                  <span className={`block text-xs ${colorDe(luz)}`}>{pideAlgo(luz) ? texto : quienes(a.enTurno)}</span>
                </span>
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
        const {luz, texto, dicho} = loDeArea(a, ahora);
        const Icono = iconoDeArea(a.clave);
        return (
          <li key={a.clave}>
            <button type="button" onClick={() => alElegir(a)} aria-label={dicho} data-luz={luz ?? undefined} data-ajeno={a.enTurno.length || a.luces.length ? undefined : ''} className="celda flex size-full items-center gap-2.5 p-3 text-left leading-tight">
              <Icono size={21} className={`shrink-0 ${pideAlgo(luz) ? 'text-marca-2' : 'text-tinta-2'}`} aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[0.8125rem] font-medium">{a.nombre}</span>
                <span className={`mt-0.5 block truncate text-xs ${colorDe(luz)}`}>{a.luces.length ? texto : quienes(a.enTurno)}</span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
