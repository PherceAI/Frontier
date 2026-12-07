'use client';

import {useState} from 'react';
import {accionDestrabar} from '@/app/acciones.ts';
import {ArrowRightIcon} from '@/componentes/iconos.ts';
import {Aviso} from '@/componentes/ui.tsx';
import {usarAccion} from '@/componentes/usar-accion.ts';

/** Las respuestas de siempre, a un toque. También se puede escribir otra. */
export function Responder({id, faltante}: {id: string; faltante: number | null}) {
  const [texto, setTexto] = useState('');
  const {ocupado, aviso, correr} = usarAccion();
  const rapidas = faltante ? [`Compramos los ${faltante}`, `Alquilamos los ${faltante}`, 'Sigan con lo que hay'] : ['Voy para allá', 'Ya mandé a alguien', 'Sigan con lo que hay'];
  return (
    <form className="mt-5" onSubmit={(e) => { e.preventDefault(); correr(() => accionDestrabar(id, texto)); }}>
      <div className="flex flex-wrap gap-2">
        {rapidas.map((r) => <button key={r} type="button" aria-pressed={texto === r} onClick={() => setTexto(r)} className="min-h-11 rounded-full bg-azul-suave px-3.5 text-sm sm:px-4 sm:text-[0.9375rem] font-semibold text-azul-2 transition-colors duration-300 hover:bg-[#dbe6ff] aria-pressed:bg-azul aria-pressed:text-white">{r}</button>)}
      </div>
      <label className="sr-only" htmlFor={`r-${id}`}>¿Cómo se resuelve?</label>
      <div className="mt-3 flex items-center gap-2 rounded-full bg-suave p-1.5 pl-5 shadow-[inset_0_0_0_1px_rgb(12_30_92/0.08)] focus-within:bg-papel focus-within:shadow-[inset_0_0_0_2px_var(--color-azul)]">
        <input id={`r-${id}`} className="h-11 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-tinta-3" placeholder="O escribe cómo se resuelve" value={texto} maxLength={300} onChange={(e) => setTexto(e.target.value)} />
        <button className="boton px-5 max-sm:size-11 max-sm:min-h-11 max-sm:px-0" disabled={ocupado || !texto.trim()}><span className="max-sm:sr-only">{ocupado ? 'Enviando…' : 'Responder'}</span><ArrowRightIcon size={17} weight="bold" aria-hidden /></button>
      </div>
      <Aviso aviso={aviso} />
    </form>
  );
}
