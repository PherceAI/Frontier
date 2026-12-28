'use client';

import {useEffect, useRef} from 'react';
import {CaretLeftIcon, XIcon} from '@/componentes/iconos.ts';

/** Una pregunta que sube desde abajo, con sus respuestas grandes. Una a la vez. */
export function Hoja({titulo, alCerrar, alVolver, children}: {titulo: string; alCerrar: () => void; alVolver?: () => void; children: React.ReactNode}) {
  const dialogo = useRef<HTMLDialogElement>(null);
  // Al abrir, el teclado va a lo que hay que escribir y no a «Cerrar».
  useEffect(() => { dialogo.current!.showModal(); dialogo.current!.querySelector('input')?.focus(); }, []);
  return (
    <dialog ref={dialogo} aria-label={titulo} onClick={(e) => e.target === e.currentTarget && alCerrar()} onClose={alCerrar}
      className="cajon fixed inset-x-0 top-auto bottom-0 mx-auto mt-auto mb-0 max-h-[92dvh] w-full max-w-lg overflow-y-auto overscroll-contain rounded-t-3xl bg-papel text-tinta sm:bottom-4 sm:rounded-3xl">
      <div className="px-5 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <div className="flex items-start gap-1">
          {alVolver && <button type="button" aria-label="Volver" className="boton boton-icono -ml-2.5" onClick={alVolver}><CaretLeftIcon size={18} weight="bold" aria-hidden /></button>}
          <h2 key={titulo} className="entra min-w-0 flex-1 pt-1.5 !text-[1.375rem]" aria-live="polite">{titulo}</h2>
          <button type="button" aria-label="Cerrar" className="boton boton-icono -mr-2.5" onClick={alCerrar}><XIcon size={18} weight="bold" aria-hidden /></button>
        </div>
        <div key={`c${titulo}`} className="entra mt-4 grid gap-2.5">{children}</div>
      </div>
    </dialog>
  );
}

export function Respuesta({texto, detalle, icono, ocupado = false, alTocar}: {texto: string; detalle?: string; icono?: React.ReactNode; ocupado?: boolean; alTocar: () => void}) {
  return (
    <button type="button" disabled={ocupado} onClick={alTocar} className="flex min-h-15 w-full items-center gap-3.5 rounded-lg border border-linea-2 px-4 py-2.5 text-left transition-colors duration-100 hover:bg-suave disabled:opacity-60">
      {icono}
      <span className="min-w-0 flex-1"><span className="block text-base leading-snug font-medium">{texto}</span>{detalle && <span className="block text-[0.875rem] text-tinta-2">{detalle}</span>}</span>
    </button>
  );
}
