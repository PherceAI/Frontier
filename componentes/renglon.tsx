import Link from 'next/link';
import {estadoDe} from '@/lib/evento.ts';
import {diaCorto, fechaLocal, horaLocal, variosDias} from '@/lib/fechas.ts';
import {numeroDe} from '@/lib/orden.ts';
import type {Renglon as Datos} from '@/nucleo/cuaderno.ts';
import {CaretRightIcon} from './iconos.ts';
import {Marca} from './ui.tsx';

/** Un evento en el cuaderno: a qué hora, qué es, dónde, cuántos y si debe. */
export function Renglon({r, ahora, zona, conFecha = false}: {r: Datos; ahora: Date; zona: string; conFecha?: boolean}) {
  const e = estadoDe(r, ahora);
  const largo = variosDias(r.inicio, r.fin);
  return (
    <Link href={`/panel/eventos/${r.id}`} className="grid grid-cols-[3.25rem_minmax(0,1fr)_auto] items-start gap-x-3 px-4 py-3.5 transition-colors duration-100 hover:bg-suave">
      <span className="pt-px font-medium">{conFecha ? <span className="text-[0.8125rem] leading-tight text-tinta-2">{diaCorto(fechaLocal(r.inicio, zona))}</span> : horaLocal(r.inicio, zona)}</span>
      <span className="min-w-0">
        <span className="block font-medium break-words">{r.titulo}</span>
        <span className="block text-[0.875rem] text-tinta-2">{[largo ? `hasta el ${diaCorto(fechaLocal(r.fin, zona))}` : r.recursos.join(' y '), `${r.cantidad} personas`, conFecha && `n.º ${numeroDe(r.numero)}`].filter(Boolean).join(', ')}</span>
        <span className="mt-1.5 block"><Marca nivel={e.nivel} texto={e.texto} /></span>
      </span>
      <CaretRightIcon size={17} className="mt-1 text-tinta-3" aria-hidden />
    </Link>
  );
}
