import {faltan} from '@/lib/fechas.ts';
import {hecho} from '@/lib/textos.ts';
import type {Mando} from '@/nucleo/mando.ts';
import {Avatar, Logo} from './ui.tsx';

const mayuscula = (s: string) => s[0].toUpperCase() + s.slice(1);

/** Lo que va pasando en la casa, con quién lo hizo. Lo que el sistema hizo solo lleva su logo. */
export function Actividad({lista, ahora}: {lista: Mando['actividad']; ahora: Date}) {
  if (!lista.length) return null;
  return (
    <section className="hoja p-5">
      <h2 className="text-base">Actividad</h2>
      <ol className="mt-4 grid grid-cols-1 gap-4">
        {lista.map((a) => (
          <li key={a.id} className="flex gap-3">
            {a.solo ? <Logo className="size-7 !rounded-full" /> : <Avatar nombre={a.quien} className="size-7 text-[0.6875rem]" />}
            <div className="min-w-0 flex-1 text-[0.8125rem] leading-snug">
              <p className="line-clamp-2"><span className="font-medium">{a.solo ? mayuscula(hecho(a.accion, a.detalle)) : a.quien.split(' ')[0]}</span>{!a.solo && ` ${hecho(a.accion, a.detalle)}`}</p>
              <p className="mt-0.5 flex min-w-0 gap-1.5 text-tinta-3"><span className="shrink-0">{ahora.getTime() - a.en.getTime() < 60_000 ? 'ahora' : faltan(a.en, ahora)}</span>{a.operacion && <span className="truncate">{a.operacion}</span>}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
