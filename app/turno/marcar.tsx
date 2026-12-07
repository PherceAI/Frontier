'use client';

import {accionTurno} from '@/app/acciones.ts';
import {Aviso} from '@/componentes/ui.tsx';
import {usarAccion} from '@/componentes/usar-accion.ts';

export function Marcar({enTurno}: {enTurno: boolean}) {
  const {ocupado, aviso, correr} = usarAccion();
  return (
    <div className="mt-3">
      <div className="flex items-center justify-between gap-3 rounded-md bg-white/10 py-2 pr-2 pl-4">
        <span>{enTurno ? 'Estás de turno' : '¿Ya empezaste tu turno?'}</span>
        <button className="min-h-11 rounded-md bg-white px-4 font-bold text-tinta disabled:opacity-60" disabled={ocupado} onClick={() => correr(() => accionTurno(!enTurno))}>
          {enTurno ? 'Terminar' : 'Empezar'}
        </button>
      </div>
      <Aviso aviso={aviso} />
    </div>
  );
}
