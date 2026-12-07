'use client';

import {accionEnlace} from '@/app/acciones.ts';
import {Aviso} from '@/componentes/ui.tsx';
import {usarAccion} from '@/componentes/usar-accion.ts';

export function UsarEnlace({token}: {token: string}) {
  const {ocupado, aviso, correr} = usarAccion();
  return (
    <>
      <button className="boton boton-grande mt-8 w-full" disabled={ocupado} onClick={() => correr(() => accionEnlace(token))}>
        {ocupado ? 'Entrando…' : 'Entrar a mi turno'}
      </button>
      <Aviso aviso={aviso} />
    </>
  );
}
