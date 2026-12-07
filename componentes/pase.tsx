import Link from 'next/link';
import type {Franja} from '@/nucleo/consultas.ts';
import {dia, faltan, horario, partesDia} from '@/lib/fechas.ts';
import {IconoArea} from './area.tsx';
import {ArrowUpRightIcon, MapPinIcon, UsersIcon} from './iconos.ts';
import {Luces} from './luces.tsx';
import {Marca, NIVEL} from './ui.tsx';

/** Cada evento es un pase de abordar: arriba cuándo y dónde, abajo del corte cómo va cada área. */
export function Pase({f, ahora, zona, cantidad}: {f: Franja; ahora: Date; zona: string; cantidad: string}) {
  const d = partesDia(f.inicio, zona);
  const problema = f.luces.some((l) => l.trabada);
  return (
    <li className="min-w-0">
      <Link href={`/panel/eventos/${f.id}`} className="hoja group flex h-full flex-col transition-transform duration-500 ease-salida hover:-translate-y-1">
        <span className="flex items-start gap-4 p-5 pb-4">
          <span className="flex w-14 shrink-0 flex-col items-center overflow-hidden rounded-2xl bg-azul-suave text-azul-2" aria-hidden>
            <span className="w-full bg-azul py-1 text-center text-xs font-semibold text-white">{d.semana}</span>
            <span className="py-1.5 text-2xl leading-none font-semibold tracking-[-0.04em]">{d.numero}</span>
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-lg leading-[1.2] font-semibold tracking-[-0.025em] text-balance">{f.titulo}</span>
            <span className="mt-1 block text-sm text-tinta-2"><span className="inline-block first-letter:uppercase">{dia(f.inicio, ahora, zona)}</span>, {horario(f.inicio, f.fin, zona)}</span>
            <span className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-sm text-tinta-2">
              <span className="flex items-center gap-1.5"><MapPinIcon size={15} weight="fill" className="text-[#7f95cb]" aria-hidden />{f.recursos.join(' y ')}</span>
              <span className="flex items-center gap-1.5"><UsersIcon size={15} weight="fill" className="text-[#7f95cb]" aria-hidden />{f.cantidad}<span className="sr-only"> {cantidad.toLowerCase()}</span></span>
            </span>
          </span>
          <ArrowUpRightIcon size={18} weight="bold" className="mt-1 shrink-0 text-[#9aa8c9] transition-transform duration-500 ease-salida group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-azul" aria-hidden />
        </span>
        {/* El corte del pase */}
        <span className="relative mx-3 block border-t-2 border-dotted border-[#cfd9ee]" aria-hidden>
          <span className="absolute -top-2.5 -left-[1.375rem] size-5 rounded-full bg-pista shadow-[inset_-1px_0_0_rgb(12_30_92/0.08)]" /><span className="absolute -top-2.5 -right-[1.375rem] size-5 rounded-full bg-pista shadow-[inset_1px_0_0_rgb(12_30_92/0.08)]" />
        </span>
        <span className="flex flex-1 flex-col justify-between gap-4 p-5 pt-4">
          {f.areas.length ? (
            <span className="flex flex-wrap gap-x-5 gap-y-3">
              {f.areas.map((a) => (
                <span key={a.clave} className="flex items-center gap-2" title={a.nombre}>
                  <IconoArea clave={a.clave} className="size-8" tamano={17} /><span className="sr-only">{a.nombre}: </span>
                  <Luces luces={f.luces.filter((l) => l.areaClave === a.clave)} />
                </span>
              ))}
            </span>
          ) : <span className="text-sm text-tinta-2">Sus tareas se reparten al confirmar.</span>}
          <span className="flex flex-wrap items-center justify-between gap-2">
            {f.estado === 'tentativa' ? <Marca nivel={null} texto={`Sin confirmar, vence ${faltan(f.expiraEn!, ahora)}`} />
              : problema ? <span className={`text-sm font-semibold ${NIVEL[f.nivel].tinta}`}>{f.motivo}</span> : <Marca nivel="verde" texto="Va a tiempo" />}
            <span className="text-sm text-tinta-2">{f.inicio > ahora ? faltan(f.inicio, ahora) : f.fin > ahora ? 'En curso' : 'Terminó'}</span>
          </span>
        </span>
      </Link>
    </li>
  );
}

export const Pases = ({lista, ...p}: {lista: Franja[]; ahora: Date; zona: string; cantidad: string}) => <ul className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">{lista.map((f) => <Pase key={f.id} f={f} {...p} />)}</ul>;
