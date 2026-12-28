'use client';

import {useTransition} from 'react';
import {accionSalir} from '@/app/acciones.ts';
import {endpointActual} from '@/lib/push-cliente.ts';
import {usarDentro} from './dentro.tsx';
import {SignOutIcon} from './iconos.ts';

/** Dentro de la app central no hace falta: se sale desde allá. */
export function Salir({conTexto = false, className = 'boton boton-icono'}: {conTexto?: boolean; className?: string}) {
  const [ocupado, empezar] = useTransition();
  if (usarDentro()) return null;
  return (
    <button type="button" aria-label="Salir" title="Salir" disabled={ocupado} onClick={() => empezar(async () => { await accionSalir(await endpointActual()); })}
      className={className}>
      <SignOutIcon size={conTexto ? 20 : 18} className={conTexto ? 'text-tinta-2' : ''} aria-hidden />{conTexto && ' Salir'}
    </button>
  );
}
