'use client';

import {usePathname} from 'next/navigation';
import {useEffect, useRef, useState} from 'react';
import {fraseDe, type compania} from '@/lib/compania.ts';
import type {Parte} from '@/nucleo/parte.ts';
import {XIcon} from './iconos.ts';
import {Consola, Habla, Respuesta, usarVoz} from './sala/voz.tsx';
import {Dibujo, Dicho, Ser} from './ser.tsx';

const [ESPERA_MS, SE_VA_MS] = [900, 9000];
/** Lo que ya dijo en esta visita: no se repite al volver a una pantalla. */
const dichas = new Set<string>();

/** Comenta la pantalla al entrar y se calla solo. */
function usarComentario(texto: string | null, callado: boolean) {
  const [dice, setDice] = useState<string | null>(null);
  const ruta = usePathname();
  useEffect(() => {
    setDice(null);
    if (!texto || callado || dichas.has(`${ruta}${texto}`)) return;
    const llega = setTimeout(() => { dichas.add(`${ruta}${texto}`); setDice(texto); }, ESPERA_MS);
    const seVa = setTimeout(() => setDice(null), ESPERA_MS + SE_VA_MS);
    return () => { clearTimeout(llega); clearTimeout(seVa); };
  }, [ruta, texto, callado]);
  return dice;
}

/** Torre no se queda en su sala: acompaña en las demás pantallas, comenta lo que hay en cada una y se le habla desde donde estés. */
export function Acompana({dice, animo, cuantos, comenta, areas, personas, zona, ahora}: Pick<Parte, 'dice' | 'animo' | 'areas' | 'personas' | 'zona' | 'ahora'> & {cuantos: number; comenta: ReturnType<typeof compania>}) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const [abierto, setAbierto] = useState(false);
  const voz = usarVoz(animo);
  const comentario = usarComentario(fraseDe(usePathname(), comenta), abierto);
  const cerrar = () => dialogo.current?.close();
  return (
    <>
      {/* Nunca hay dos caras: con su panel abierto, la de la esquina se va. */}
      {!abierto && (
        <div className="pointer-events-none fixed right-3 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-20 flex items-end gap-2.5 lg:right-6 lg:bottom-6">
          <div role="status">{comentario && <p className="globo max-w-[min(17rem,calc(100vw-6.5rem))] px-3.5 py-2.5 text-sm leading-snug text-pretty"><Dicho texto={comentario} /></p>}</div>
          <button type="button" onClick={() => { dialogo.current?.showModal(); setAbierto(true); }} aria-label={cuantos ? `Hablar con Torre. ${cuantos} ${cuantos === 1 ? 'cosa te necesita' : 'cosas te necesitan'}` : 'Hablar con Torre'}
            className="pointer-events-auto relative rounded-[31%] transition-transform duration-150 active:scale-95">
            <Ser estado={comentario ? 'hablando' : animo} className="size-[3.75rem]" />
            {cuantos > 0 && <span className="absolute -top-1.5 -right-1.5 z-10 flex h-[1.375rem] min-w-[1.375rem] items-center justify-center rounded-full border-2 border-papel bg-marca-boton px-1 text-xs font-semibold text-sobre" aria-hidden>{Math.min(cuantos, 99)}</span>}
          </button>
        </div>
      )}
      <dialog ref={dialogo} aria-label="Torre" onClick={(e) => e.target === e.currentTarget && cerrar()} onClose={() => { setAbierto(false); voz.cerrar(); }}
        className="cajon fixed inset-x-0 top-auto bottom-0 m-0 max-h-[90dvh] w-full max-w-none overflow-y-auto overscroll-contain rounded-t-3xl bg-papel text-tinta sm:right-6 sm:bottom-6 sm:left-auto sm:w-[27rem] sm:rounded-3xl">
        {abierto && (
          <div className="px-4 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-5">
            <div className={`relative ${voz.contesta ? 'pb-5' : 'pb-[4.25rem]'}`}>
              {!voz.contesta && <Dibujo pensando={voz.pensando} dice={voz.hecho ?? dice[0]} />}
              <div className="relative flex items-start gap-3">
                <Ser estado={voz.estado} className="size-16" />
                <Habla voz={voz} dice={dice} />
                <button type="button" aria-label="Cerrar" className="boton boton-icono -mt-1 -mr-2" onClick={cerrar}><XIcon size={18} weight="bold" aria-hidden /></button>
              </div>
              <div className="relative"><Respuesta voz={voz} areas={areas} gente={personas} zona={zona} ahora={ahora} /></div>
            </div>
            <Consola voz={voz} id="consola-acompana" sugerencias={['¿Cómo va todo?', '¿Quién está en turno?', 'Encárgale a…']} enfocar />
          </div>
        )}
      </dialog>
    </>
  );
}
