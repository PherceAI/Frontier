'use client';

import {useState, useTransition} from 'react';
import type {Respuesta} from '@/app/acciones.ts';

/** Llama a una acción del servidor y cuenta qué pasó. Si no hay señal, lo dice y no se pierde lo escrito.
 *  Con `alLograr`, la buena noticia la muestra quien lo llama: sirve cuando lo resuelto desaparece de la pantalla. */
export function usarAccion(alLograr?: (texto: string) => void) {
  const [ocupado, empezar] = useTransition();
  const [aviso, setAviso] = useState<{ok: boolean; texto: string} | null>(null);
  function correr<T>(accion: () => Promise<Respuesta<T>>, alTerminar?: (datos: T | undefined) => void) {
    setAviso(null);
    empezar(async () => {
      let r: Respuesta<T>;
      try {
        r = await accion();
      } catch (e) {
        // Next usa una excepción para navegar: no es un fallo.
        if (String((e as {digest?: string})?.digest ?? '').startsWith('NEXT_')) throw e;
        setAviso({ok: false, texto: 'No se guardó. Revisa tu señal e intenta otra vez.'});
        return;
      }
      if (!r) return;
      if (r.ok && r.mensaje && alLograr) alLograr(r.mensaje);
      else setAviso(r.mensaje ? {ok: r.ok, texto: r.mensaje} : null);
      if (r.ok) alTerminar?.(r.datos);
    });
  }
  return {ocupado, aviso, correr, setAviso};
}
