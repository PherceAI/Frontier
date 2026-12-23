'use client';

import Link from 'next/link';
import {accionRecordar} from '@/app/acciones.ts';
import type {Nota} from '@/nucleo/vigia.ts';
import {BellRingingIcon, CaretRightIcon} from './iconos.ts';
import {Aviso, IconoNivel} from './ui.tsx';
import {usarAccion} from './usar-accion.ts';

function Fila({n}: {n: Nota}) {
  const {ocupado, aviso, correr} = usarAccion();
  return (
    <li className="flex gap-3 p-4">
      <IconoNivel nivel={n.nivel} />
      <div className="min-w-0 flex-1">
        <p className="pt-1 leading-snug text-pretty">{n.texto}</p>
        {(n.preguntar || n.operacionId || n.clave === 'turnos') && !aviso?.ok && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {n.preguntar && <button className="boton boton-2 boton-chico" disabled={ocupado} onClick={() => correr(() => accionRecordar(n.operacionId!, n.preguntar!))}><BellRingingIcon size={16} weight="regular" aria-hidden /> {ocupado ? 'Avisando…' : n.preguntar === 'area' ? 'Preguntar al área' : 'Preguntar a Gerencia'}</button>}
            <Link href={n.operacionId ? `/panel/eventos/${n.operacionId}` : '/panel/equipo'} className="inline-flex min-h-8 items-center gap-1 rounded-full px-2.5 text-[0.8125rem] font-medium text-marca transition-colors duration-100 hover:bg-marca-suave [@media(pointer:coarse)]:min-h-11">{n.operacionId ? 'Ver' : 'Ver equipo'} <CaretRightIcon size={13} weight="bold" aria-hidden /></Link>
          </div>
        )}
        <Aviso aviso={aviso} />
      </div>
    </li>
  );
}

/** La Torre como compañera de trabajo: cuenta lo que notó y deja actuar ahí mismo. */
export function NotasTorre({notas, className}: {notas: Nota[]; className?: string}) {
  if (!notas.length) return null;
  return (
    <section className={className}>
      <h2 className="mb-3 text-base">Torre notó esto</h2>
      <ul className="hoja divide-y divide-linea">{notas.map((n) => <Fila key={n.clave} n={n} />)}</ul>
    </section>
  );
}
