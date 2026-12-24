'use client';

import {useTransition} from 'react';
import {accionSalir} from '@/app/acciones.ts';
import {endpointActual} from '@/lib/push-cliente.ts';
import {usarDentro} from './dentro.tsx';
import {SignOutIcon} from './iconos.ts';

export function Salir() {
  const [ocupado, empezar] = useTransition();
  if (usarDentro()) return null;
  return (
    <button type="button" aria-label="Salir" title="Salir" disabled={ocupado} onClick={() => empezar(async () => { await accionSalir(await endpointActual()); })}
      className="boton boton-icono">
      <SignOutIcon size={18} aria-hidden />
    </button>
  );
}
