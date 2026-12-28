'use client';

import {useRouter} from 'next/navigation';
import {accionAceptar} from '@/app/acciones.ts';
import {Aviso} from '@/componentes/ui.tsx';
import {usarAccion} from '@/componentes/usar-accion.ts';

export function Aceptar({token, version}: {token: string; version: number}) {
  const router = useRouter();
  const {ocupado, aviso, correr} = usarAccion();
  return (
    <>
      <button type="button" className="boton boton-marca boton-grande w-full" disabled={ocupado} onClick={() => correr(() => accionAceptar(token, version), () => { router.refresh(); window.scrollTo({top: 0}); })}>{ocupado ? 'Un momento…' : 'Acepto la cotización'}</button>
      <Aviso aviso={aviso} />
    </>
  );
}
