'use client';

import {accionResolverExcepcion} from '@/app/acciones.ts';
import {CheckIcon} from '@/componentes/iconos.ts';
import {Aviso} from '@/componentes/ui.tsx';
import {usarAccion} from '@/componentes/usar-accion.ts';

export function Resolver({id}: {id: string}) {
  const {ocupado, aviso, correr} = usarAccion();
  return (
    <div className="mt-6">
      <div className="grid grid-cols-2 gap-3 sm:max-w-md">
        <button className="boton boton-grande px-4" disabled={ocupado} onClick={() => correr(() => accionResolverExcepcion(id, true))}><CheckIcon size={20} weight="bold" aria-hidden /> Aprobar</button>
        <button className="boton boton-2 boton-grande px-4" disabled={ocupado} onClick={() => correr(() => accionResolverExcepcion(id, false))}>Rechazar</button>
      </div>
      <Aviso aviso={aviso} />
    </div>
  );
}
