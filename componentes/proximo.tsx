import Link from 'next/link';
import type {Franja} from '@/nucleo/consultas.ts';
import {cuando} from '@/lib/fechas.ts';
import {IconoArea} from './area.tsx';
import {Aproximacion} from './cabina.tsx';
import {Cuenta} from './cuenta.tsx';
import {ArrowRightIcon} from './iconos.ts';
import {Luces} from './luces.tsx';

/** Lo que viene, con su cuenta regresiva y una luz por tarea. */
export function Proximo({f, ahora, zona, cantidad, className = ''}: {f: Franja; ahora: Date; zona: string; cantidad: string; className?: string}) {
  const enCurso = f.inicio <= ahora;
  return (
    <Link href={`/panel/eventos/${f.id}`} className={`group relative isolate flex flex-col overflow-hidden rounded-[24px] bg-white/[0.07] p-5 shadow-[inset_0_0_0_1px_rgb(255_255_255/0.14),inset_0_1px_0_rgb(255_255_255/0.2)] transition-colors duration-500 hover:bg-white/10 sm:p-6 ${className}`}>
      <Aproximacion className="-top-1 right-[-2.75rem] -z-10 w-[13rem] sm:-top-5 sm:right-[-6.5rem] sm:w-[26rem] opacity-80 [mask-image:linear-gradient(#000_38%,transparent_60%)]" />
      <span className="block text-white/85">{enCurso ? 'En curso ahora' : 'Lo próximo empieza en'}</span>
      <span><Cuenta hasta={enCurso ? f.fin : f.inicio} ahora={ahora} className="mt-2 text-[4rem] leading-[0.9] sm:text-[5.25rem]" />{enCurso && <span className="ml-2 text-white/85">para terminar</span>}</span>
      <span className="mt-auto flex items-end justify-between gap-4 pt-6">
        <span className="min-w-0"><span className="block text-xl leading-tight font-semibold tracking-[-0.025em] text-balance">{f.titulo}</span><span className="mt-1 block text-sm text-white/85"><span className="inline-block first-letter:uppercase">{cuando(f.inicio, ahora, zona)}</span>. {f.recursos.join(' y ')}, {f.cantidad} {cantidad.toLowerCase()}</span></span>
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white text-azul-2 transition-transform duration-500 ease-salida group-hover:translate-x-1" aria-hidden><ArrowRightIcon size={19} weight="bold" /></span>
      </span>
      {f.areas.length > 0 && (
        <span className="mt-5 flex flex-wrap gap-x-5 gap-y-3 border-t border-white/15 pt-5">
          {f.areas.map((a, i) => <span key={a.clave} className="flex items-center gap-2" title={a.nombre}><IconoArea clave={a.clave} className="size-8" tamano={17} /><span className="sr-only">{a.nombre}: </span><Luces luces={f.luces.filter((l) => l.areaClave === a.clave)} desde={i * 3} /></span>)}
        </span>
      )}
    </Link>
  );
}

/** Cuántas tareas van a tiempo, con los datos de verdad: lo trabado y lo vencido no cuenta. */
export function pulso(lista: Franja[]) {
  const luces = lista.flatMap((f) => f.luces);
  const mal = luces.filter((l) => l.trabada && l.estado !== 'verificada');
  return {total: luces.length, mal: mal.length, bien: luces.length - mal.length, riesgo: mal.filter((l) => l.nivel === 'rojo').length};
}
