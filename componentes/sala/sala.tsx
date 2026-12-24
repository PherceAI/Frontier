'use client';

import {useState, type ReactNode} from 'react';
import type {Parte} from '@/nucleo/parte.ts';
import {Ser} from '../ser.tsx';
import {Asuntos} from './asuntos.tsx';
import {Mapa, Tablerito} from './mapa.tsx';
import {Consola, Habla, usarVoz} from './voz.tsx';

const SUGERENCIAS = ['¿Cómo va todo?', '¿Quién está en turno?', '¿Qué hay mañana?', 'Encárgale a…'];

/** En pantalla grande se ve todo a la vez. En el teléfono, una parte: la sala nunca es una página larguísima. */
const VISTAS = [['casa', 'La casa'], ['aplicaciones', 'Aplicaciones'], ['vivo', 'En vivo'], ['agenda', 'Agenda']] as const;
type Vista = (typeof VISTAS)[number][0];

/** El centro de mando: Torre en medio, la casa conectada a su alrededor y lo que espera una decisión, a un lado. */
export function Sala({p, zona, partes}: {p: Pick<Parte, 'dice' | 'animo' | 'areas' | 'personas' | 'asuntos' | 'ahora'> & {movimientos: {id: number; areaClave: string | null; solo: boolean}[]}; zona: string; partes: Record<Exclude<Vista, 'casa'>, ReactNode>}) {
  const [vista, setVista] = useState<Vista>('casa');
  const ver = (v: Vista) => (vista === v ? '' : 'max-lg:hidden');
  const voz = usarVoz(p.animo);
  const elegibles = p.areas.map(({id, clave, nombre}) => ({id, clave, nombre}));
  const porArea = (a: {nombre: string}) => void voz.preguntar(`¿Cómo va ${a.nombre}?`);
  return (
    <div className="grid grid-cols-1 items-start gap-x-6 gap-y-8 xl:grid-cols-[minmax(0,1fr)_24rem]">
      <div className="min-w-0">
        <div className="max-lg:hidden"><Mapa areas={p.areas} movimientos={p.movimientos} ahora={p.ahora} alElegir={porArea}><Ser estado={voz.estado} className="w-[clamp(9.5rem,15vw,13rem)]" /></Mapa></div>
        <div className="flex justify-center lg:hidden"><Ser estado={voz.estado} className="size-36" /></div>
        <div className="mx-auto mt-2 max-w-[46rem]">
          <Habla voz={voz} dice={p.dice} areas={elegibles} gente={p.personas} zona={zona} ahora={p.ahora} centrado />
          <div className="mt-5"><Consola voz={voz} sugerencias={SUGERENCIAS} /></div>
        </div>
      </div>
      <Asuntos asuntos={p.asuntos} gente={p.personas} areas={elegibles} zona={zona} ahora={p.ahora} alLograr={voz.celebrar} />
      <div className="-mb-4 grid grid-cols-[auto_auto_auto_auto] rounded-full border border-linea p-1 lg:hidden" role="group" aria-label="Qué ver">
        {VISTAS.map(([v, nombre]) => <button key={v} type="button" aria-pressed={vista === v} onClick={() => setVista(v)} className="min-h-11 rounded-full px-1.5 text-[0.8125rem] font-medium text-tinta-2 transition-colors duration-100 aria-pressed:bg-marca-suave aria-pressed:text-tinta">{nombre}</button>)}
      </div>
      <div className={`lg:hidden ${ver('casa')}`}><h2 className="sr-only">La casa ahora</h2><Tablerito areas={p.areas} ahora={p.ahora} alElegir={(a) => { porArea(a); scrollTo({top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'}); }} /></div>
      <div className={`xl:col-start-1 xl:row-start-2 ${ver('aplicaciones')}`}>{partes.aplicaciones}</div>
      <div className={`xl:col-start-2 xl:row-span-2 xl:row-start-2 ${ver('vivo')}`}>{partes.vivo}</div>
      <div className={`min-w-0 xl:col-start-1 xl:row-start-3 ${ver('agenda')}`}>{partes.agenda}</div>
    </div>
  );
}
