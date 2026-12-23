'use client';

import {accionResolverExcepcion} from '@/app/acciones.ts';
import {CheckIcon} from '@/componentes/iconos.ts';
import {Aviso} from '@/componentes/ui.tsx';
import {usarAccion} from '@/componentes/usar-accion.ts';

export function Resolver({id}: {id: string}) {
  const {ocupado, aviso, correr} = usarAccion();
  return (
    <div className="mt-4">
      <div className="flex gap-2">
        <button className="boton" disabled={ocupado} onClick={() => correr(() => accionResolverExcepcion(id, true))}><CheckIcon size={15} aria-hidden /> Aprobar</button>
        <button className="boton boton-2" disabled={ocupado} onClick={() => correr(() => accionResolverExcepcion(id, false))}>Rechazar</button>
      </div>
      <Aviso aviso={aviso} />
    </div>
  );
}
