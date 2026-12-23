'use client';

import {useState} from 'react';
import {accionAtender, accionDestrabar} from '@/app/acciones.ts';
import {EyeIcon} from '@/componentes/iconos.ts';
import {Aviso} from '@/componentes/ui.tsx';
import {usarAccion} from '@/componentes/usar-accion.ts';

/** Las respuestas de siempre, a un toque. También se puede escribir otra. */
export function Responder({id, faltante, atendida = true, alLograr}: {id: string; faltante: number | null; atendida?: boolean; alLograr?: (texto: string) => void}) {
  const [texto, setTexto] = useState('');
  const {ocupado, aviso, correr} = usarAccion(alLograr);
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
      {!atendida && <button type="button" className="mt-1.5 -ml-2 flex min-h-8 items-center gap-1.5 rounded-full px-2 text-[0.8125rem] font-medium text-marca transition-colors duration-100 hover:bg-marca-suave [@media(pointer:coarse)]:min-h-11" disabled={ocupado} onClick={() => correr(() => accionAtender(id))}><EyeIcon size={16} aria-hidden /> Todavía no sé, lo estoy viendo</button>}
      <Aviso aviso={aviso} />
    </form>
  );
}
