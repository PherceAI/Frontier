import Link from 'next/link';
import {ChevronRight} from 'lucide-react';
import type {Nota} from '@/nucleo/vigia.ts';
import {Logo, NIVEL} from './ui.tsx';

/** La Torre como compañera de trabajo: cuenta lo que notó, de lo más urgente a lo que salió bien. */
export function NotasTorre({notas, className}: {notas: Nota[]; className?: string}) {
  if (!notas.length) return null;
  return (
    <section className={className}>
      <h2 className="mb-4 flex items-center gap-2.5 text-xl"><Logo className="size-7" /> Torre notó esto</h2>
      <ul className="hoja divide-y divide-linea overflow-hidden">
        {notas.map((n) => {
          const {Icono, suave, texto} = NIVEL[n.nivel];
          const cuerpo = (
            <>
              <span className={`flex size-9 shrink-0 items-center justify-center rounded-xl ${suave}`}><Icono size={18} strokeWidth={2} aria-hidden /><span className="sr-only">{texto}: </span></span>
              <span className="min-w-0 flex-1 pt-1.5 leading-snug">{n.texto}</span>
            </>
          );
          return (
            <li key={n.clave}>
              {n.operacionId
                ? <Link href={`/panel/eventos/${n.operacionId}`} className="group flex gap-3.5 px-5 py-3.5 transition-colors hover:bg-[#f8faff]">{cuerpo}<ChevronRight size={16} className="mt-2.5 shrink-0 text-[#98a4c0] transition-transform group-hover:translate-x-0.5" aria-hidden /></Link>
                : <div className="flex gap-3.5 px-5 py-3.5">{cuerpo}</div>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
