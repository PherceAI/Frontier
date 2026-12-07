'use client';

import {useTransition} from 'react';
import {accionSalir} from '@/app/acciones.ts';
import {endpointActual} from '@/lib/push-cliente.ts';
import {SignOutIcon} from './iconos.ts';

export function Salir({claro = false}: {claro?: boolean}) {
  const [ocupado, empezar] = useTransition();
  return (
    <button type="button" aria-label="Salir" title="Salir" disabled={ocupado} onClick={() => empezar(async () => { await accionSalir(await endpointActual()); })}
      className={`flex size-11 shrink-0 items-center justify-center rounded-full transition-colors ${claro ? 'bg-white/12 text-white hover:bg-white/20' : 'text-tinta-2 hover:bg-papel hover:text-tinta'}`}>
      <SignOutIcon size={19} weight="bold" aria-hidden />
    </button>
  );
}
