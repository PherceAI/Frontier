'use client';

import {accionTurno} from '@/app/acciones.ts';
import {Aviso} from '@/componentes/ui.tsx';
import {usarAccion} from '@/componentes/usar-accion.ts';

/** Un interruptor: encendido, los avisos de tu área te llegan a ti. Fuera de turno ocupa su propia fila para que no se olvide. */
export function Marcar({enTurno}: {enTurno: boolean}) {
  const {ocupado, aviso, correr} = usarAccion();
  return (
    <div className={enTurno ? '' : 'order-last mt-3 basis-full'}>
      <button type="button" role="switch" aria-checked={enTurno} aria-label="En turno" disabled={ocupado} onClick={() => correr(() => accionTurno(!enTurno))}
        className={`flex items-center justify-between gap-3 text-left font-medium disabled:opacity-60 ${enTurno ? 'min-h-11 px-2' : 'min-h-12 w-full rounded-xl border border-linea-2 px-3'}`}>
        {!enTurno && 'Toca para empezar tu turno'}
        <span className={`relative h-6 w-10 shrink-0 rounded-full transition-colors duration-150 ${enTurno ? 'bg-verde' : 'bg-apagado'}`} aria-hidden>
          <span className={`absolute top-0.5 left-0.5 size-5 rounded-full bg-white transition-transform duration-150 ${enTurno ? 'translate-x-4' : ''}`} />
        </span>
      </button>
      {!aviso?.ok && <Aviso aviso={aviso} />}
    </div>
  );
}
