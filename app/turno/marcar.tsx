'use client';

import {accionTurno} from '@/app/acciones.ts';
import {Aviso} from '@/componentes/ui.tsx';
import {usarAccion} from '@/componentes/usar-accion.ts';

/** Un interruptor: encendido, los avisos de tu área te llegan a ti. Fuera de turno ocupa su propia fila para que no se olvide. */
export function Marcar({enTurno}: {enTurno: boolean}) {
  const {ocupado, aviso, correr} = usarAccion();
  return (
    <div className={enTurno ? '' : 'order-last mt-2 basis-full'}>
      <button type="button" role="switch" aria-checked={enTurno} aria-label="En turno" disabled={ocupado} onClick={() => correr(() => accionTurno(!enTurno))}
        className={`flex items-center justify-between gap-3 rounded-full text-left font-semibold transition-colors duration-300 disabled:opacity-70 ${enTurno ? 'min-h-11' : 'min-h-14 w-full bg-white py-1.5 pr-2 pl-5 text-azul-2'}`}>
        {!enTurno && 'Toca para empezar tu turno'}
        <span className={`relative h-10 w-[4.25rem] shrink-0 rounded-full transition-colors duration-300 ${enTurno ? 'bg-[#2fbf77]' : 'bg-[#c9d5ee]'}`} aria-hidden>
          <span className={`absolute top-1 left-1 size-8 rounded-full bg-white shadow-[0_3px_8px_rgb(7_15_44/0.35)] transition-transform duration-500 ease-salida ${enTurno ? 'translate-x-7' : ''}`} />
        </span>
      </button>
      {!aviso?.ok && <Aviso aviso={aviso} />}
    </div>
  );
}
