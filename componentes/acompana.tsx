'use client';

import {useRef, useState} from 'react';
import type {Parte} from '@/nucleo/parte.ts';
import {XIcon} from './iconos.ts';
import {Consola, Habla, usarVoz} from './sala/voz.tsx';
import {Ser} from './ser.tsx';

/** Torre no se queda en su sala: acompaña en las demás pantallas y se le habla desde donde estés. */
export function Acompana({dice, animo, cuantos, areas, personas, zona, ahora}: Pick<Parte, 'dice' | 'animo' | 'areas' | 'personas' | 'zona' | 'ahora'> & {cuantos: number}) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const [abierto, setAbierto] = useState(false);
  const voz = usarVoz(animo);
  const cerrar = () => dialogo.current?.close();
  return (
    <>
      <button type="button" onClick={() => { dialogo.current?.showModal(); setAbierto(true); }} aria-label={cuantos ? `Hablar con Torre. ${cuantos} ${cuantos === 1 ? 'cosa te necesita' : 'cosas te necesitan'}` : 'Hablar con Torre'}
        className="fixed right-3 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-20 rounded-full bg-papel shadow-[0_0_0_1px_var(--color-linea-2),0_14px_34px_-10px_#000] transition-transform duration-150 hover:scale-105 active:scale-95 lg:right-6 lg:bottom-6">
        <Ser estado={animo} aros={false} className="size-16" />
        {cuantos > 0 && <span className="absolute -top-0.5 -right-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-naranja px-1 text-xs font-medium text-[#06100c]" aria-hidden>{Math.min(cuantos, 99)}</span>}
      </button>
      <dialog ref={dialogo} aria-label="Torre" onClick={(e) => e.target === e.currentTarget && cerrar()} onClose={() => { setAbierto(false); voz.cerrar(); }}
        className="cajon fixed inset-x-0 top-auto bottom-0 m-0 max-h-[90dvh] w-full max-w-none overflow-y-auto overscroll-contain rounded-t-3xl bg-papel text-tinta sm:right-6 sm:bottom-6 sm:left-auto sm:w-[27rem] sm:rounded-3xl">
        {abierto && (
          <div className="px-4 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-5">
            <div className="flex items-start justify-between"><Ser estado={voz.estado} aros={false} className="-ml-2 size-20" /><button type="button" aria-label="Cerrar" className="boton boton-icono" onClick={cerrar}><XIcon size={18} weight="bold" aria-hidden /></button></div>
            <div className="mt-1 mb-5"><Habla voz={voz} dice={dice} areas={areas} gente={personas} zona={zona} ahora={ahora} /></div>
            <Consola voz={voz} id="consola-acompana" sugerencias={['¿Cómo va todo?', '¿Quién está en turno?', 'Encárgale a…']} enfocar />
          </div>
        )}
      </dialog>
    </>
  );
}
