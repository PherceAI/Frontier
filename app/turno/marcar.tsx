'use client';

import {accionTurno} from '@/app/acciones.ts';
import {Aviso} from '@/componentes/ui.tsx';
import {usarAccion} from '@/componentes/usar-accion.ts';

export function Marcar({enTurno}: {enTurno: boolean}) {
  const {ocupado, aviso, correr} = usarAccion();
  return (
    <div className="mt-5">
      <div className="flex items-center justify-between gap-3 rounded-[18px] bg-white/15 py-2 pr-2 pl-4">
        <span className="flex items-center gap-2.5 font-medium">
          <span className={`size-2 rounded-full ${enTurno ? 'bg-[#6ff0b0]' : 'bg-white/40'}`} aria-hidden />{enTurno ? 'Estás de turno' : '¿Ya empezaste tu turno?'}
        </span>
        <button className={`min-h-11 rounded-xl px-4 font-medium transition-transform active:scale-[0.98] disabled:opacity-60 ${enTurno ? 'bg-white/20 text-white' : 'bg-white text-azul'}`} disabled={ocupado} onClick={() => correr(() => accionTurno(!enTurno))}>
          {enTurno ? 'Terminar' : 'Empezar'}
        </button>
      </div>
      <Aviso aviso={aviso} />
    </div>
  );
}
