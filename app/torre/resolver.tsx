'use client';

import {accionResolverExcepcion} from '@/app/acciones.ts';
import {Aviso} from '@/componentes/ui.tsx';
import {usarAccion} from '@/componentes/usar-accion.ts';

export function Resolver({id}: {id: string}) {
  const {ocupado, aviso, correr} = usarAccion();
  return (
    <div>
      <div className="flex gap-2">
        <button className="boton flex-1 sm:flex-none" disabled={ocupado} onClick={() => correr(() => accionResolverExcepcion(id, true))}>Aprobar</button>
        <button className="boton boton-2 flex-1 sm:flex-none" disabled={ocupado} onClick={() => correr(() => accionResolverExcepcion(id, false))}>Rechazar</button>
      </div>
      <Aviso aviso={aviso} />
    </div>
  );
}
