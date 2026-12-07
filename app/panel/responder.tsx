'use client';

import {useState} from 'react';
import {accionDestrabar} from '@/app/acciones.ts';
import {Aviso} from '@/componentes/ui.tsx';
import {usarAccion} from '@/componentes/usar-accion.ts';

export function Responder({id}: {id: string}) {
  const [texto, setTexto] = useState('');
  const {ocupado, aviso, correr} = usarAccion();
  return (
    <form className="mt-3 max-w-xl" onSubmit={(e) => { e.preventDefault(); correr(() => accionDestrabar(id, texto)); }}>
      <label className="sr-only" htmlFor={`r-${id}`}>¿Cómo se resuelve?</label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input id={`r-${id}`} className="campo min-w-0" placeholder="¿Cómo se resuelve?" value={texto} maxLength={300} onChange={(e) => setTexto(e.target.value)} />
        <button className="boton" disabled={ocupado || !texto.trim()}>{ocupado ? 'Enviando…' : 'Responder'}</button>
      </div>
      <Aviso aviso={aviso} />
    </form>
  );
}
