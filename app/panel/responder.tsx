'use client';

import {useState} from 'react';
import {accionDestrabar} from '@/app/acciones.ts';
import {Aviso} from '@/componentes/ui.tsx';
import {usarAccion} from '@/componentes/usar-accion.ts';

/** Las respuestas de siempre, a un toque. También se puede escribir otra. */
export function Responder({id, faltante}: {id: string; faltante: number | null}) {
  const [texto, setTexto] = useState('');
  const {ocupado, aviso, correr} = usarAccion();
  const rapidas = faltante ? [`Compramos los ${faltante}`, `Alquilamos los ${faltante}`, 'Sigan con lo que hay'] : ['Voy para allá', 'Ya mandé a alguien', 'Sigan con lo que hay'];
  return (
    <form className="mt-3" onSubmit={(e) => { e.preventDefault(); correr(() => accionDestrabar(id, texto)); }}>
      <div className="flex flex-wrap gap-1.5">
        {rapidas.map((r) => <button key={r} type="button" aria-pressed={texto === r} onClick={() => setTexto(r)} className="boton boton-2 boton-chico aria-pressed:!border-marca aria-pressed:!bg-marca-suave aria-pressed:!text-marca-2">{r}</button>)}
      </div>
      <label className="sr-only" htmlFor={`r-${id}`}>¿Cómo se resuelve?</label>
      <div className="mt-2 flex gap-1.5">
        <input id={`r-${id}`} className="campo min-w-0 flex-1" placeholder="Otra respuesta" value={texto} maxLength={300} onChange={(e) => setTexto(e.target.value)} />
        <button className="boton !min-h-full" disabled={ocupado || !texto.trim()}>{ocupado ? 'Enviando…' : 'Responder'}</button>
      </div>
      <Aviso aviso={aviso} />
    </form>
  );
}
