'use client';

import {accionEnlace} from '@/app/acciones.ts';
import {Aviso} from '@/componentes/ui.tsx';
import {usarAccion} from '@/componentes/usar-accion.ts';

export function UsarEnlace({token}: {token: string}) {
  const {ocupado, aviso, correr} = usarAccion();
  return (
    <>
      <button className="boton mt-6 min-h-13 w-full text-base" disabled={ocupado} onClick={() => correr(() => accionEnlace(token))}>
        {ocupado ? 'Entrando…' : 'Entrar a mi turno'}
      </button>
      <Aviso aviso={aviso} />
    </>
  );
}
