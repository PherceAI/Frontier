'use client';

import {useCallback, useEffect, useState} from 'react';
import {Vacio} from '@/componentes/ui.tsx';
import {Tarjeta, type DatosTarjeta} from './tarjeta.tsx';

/** Primero lo que la persona puede hacer; aparte, lo que ya avisó y está en manos de Gerencia. */
export function Lista({tareas, vacio}: {tareas: DatosTarjeta[]; vacio: React.ReactNode}) {
  const [hecho, setHecho] = useState<{texto: string} | null>(null);
  // La tarjeta se mueve o desaparece al guardar: el mensaje vive aquí, siempre a la vista.
  const alGuardar = useCallback((texto: string) => setHecho({texto}), []);
  useEffect(() => {
    if (!hecho) return;
    const id = setTimeout(() => setHecho(null), 7000);
    return () => clearTimeout(id);
  }, [hecho]);

  const pendientes = tareas.filter((t) => !t.bloqueo);
  const avisadas = tareas.filter((t) => t.bloqueo);
  const tarjetas = (lista: DatosTarjeta[]) => <ul className="grid gap-3">{lista.map((t) => <Tarjeta key={t.id} t={t} alGuardar={alGuardar} />)}</ul>;

  return (
    <>
      {pendientes.length > 0 ? (
        <>
          <h2 className="mb-3 text-lg">{pendientes.length === 1 ? 'Te toca 1 cosa' : `Te tocan ${pendientes.length} cosas`}</h2>
          {tarjetas(pendientes)}
        </>
      ) : avisadas.length ? <Vacio titulo="Ya hiciste tu parte">Gerencia está resolviendo lo que avisaste.</Vacio> : vacio}
      {avisadas.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 text-lg">Gerencia lo está viendo</h2>
          {tarjetas(avisadas)}
        </section>
      )}
      <div role="status" className="pointer-events-none fixed inset-x-0 bottom-0 z-20 mx-auto max-w-lg px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {hecho && <p className="rounded-md bg-verde px-4 py-3 font-bold text-white shadow-[0_4px_16px_rgb(16_35_59/0.25)]">{hecho.texto}</p>}
      </div>
    </>
  );
}
