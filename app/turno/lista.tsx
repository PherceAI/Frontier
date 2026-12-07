'use client';

import {useCallback, useEffect, useState} from 'react';
import {Check} from 'lucide-react';
import {Logo, Vacio} from '@/componentes/ui.tsx';
import {Tarjeta, type DatosTarjeta} from './tarjeta.tsx';

/** Primero lo que la persona puede hacer; aparte, lo que ya avisó y está en manos de Gerencia. */
export function Lista({tareas, vacio}: {tareas: DatosTarjeta[]; vacio: React.ReactNode}) {
  const [hecho, setHecho] = useState<{texto: string} | null>(null);
  const [tocada, setTocada] = useState<string | null>(null);
  // La tarjeta se mueve o desaparece al guardar: el mensaje vive aquí, siempre a la vista.
  const alGuardar = useCallback((texto: string) => { setHecho({texto}); setTocada(null); }, []);
  useEffect(() => {
    if (!hecho) return;
    const id = setTimeout(() => setHecho(null), 7000);
    return () => clearTimeout(id);
  }, [hecho]);

  const pendientes = tareas.filter((t) => !t.bloqueo);
  const avisadas = tareas.filter((t) => t.bloqueo);
  // Una sola tarjeta abierta: la que la persona tocó o, si no, la primera pendiente.
  const abierta = tareas.some((t) => t.id === tocada) || tocada === '' ? tocada : pendientes[0]?.id;
  const tarjetas = (lista: DatosTarjeta[]) => (
    <ul className="grid gap-3">
      {lista.map((t) => <Tarjeta key={t.id} t={t} abierta={t.id === abierta} alTocar={() => setTocada(t.id === abierta ? '' : t.id)} alGuardar={alGuardar} />)}
    </ul>
  );

  return (
    <>
      {pendientes.length > 0 ? (
        <>
          <h2 className="mb-4 text-xl">{pendientes.length === 1 ? 'Te toca 1 cosa' : `Te tocan ${pendientes.length} cosas`}</h2>
          {pendientes.length > 1 && <p className="-mt-2 mb-4 flex items-center gap-2.5 text-tinta-2"><Logo className="size-6" /> Empieza por la primera, es la más urgente.</p>}
          {tarjetas(pendientes)}
        </>
      ) : avisadas.length ? <Vacio titulo="Ya hiciste tu parte">Gerencia está resolviendo lo que avisaste.</Vacio> : vacio}
      {avisadas.length > 0 && (
        <section className="mt-9">
          <h2 className="mb-4 text-xl">Gerencia lo está viendo</h2>
          {tarjetas(avisadas)}
        </section>
      )}
      <div role="status" className="pointer-events-none fixed inset-x-0 bottom-0 z-20 mx-auto max-w-lg px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {hecho && <p className="entra flex items-center gap-3 rounded-2xl bg-tinta px-4 py-3.5 font-medium text-white shadow-flota"><span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-verde"><Check size={16} strokeWidth={2.5} aria-hidden /></span>{hecho.texto}</p>}
      </div>
    </>
  );
}
