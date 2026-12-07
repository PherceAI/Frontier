import Link from 'next/link';
import type {Franja} from '@/nucleo/consultas.ts';
import type {Nivel} from '@/nucleo/semaforo.ts';
import {fechaLocal, horaLocal, partesDia, sumarDias, aUtc} from '@/lib/fechas.ts';
import {NIVEL} from './ui.tsx';

/** El radar de la casa. Con `vivo`, gira: la Torre está pendiente. */
export function Radar({className = '', vivo = false}: {className?: string; vivo?: boolean}) {
  return (
    <span className={`pointer-events-none absolute block aspect-square ${className}`} aria-hidden>
      {vivo && <span className="barrido absolute inset-0" />}
      <svg viewBox="0 0 600 600" fill="none" stroke="#fff" className="absolute inset-0 opacity-[0.16]">
        {[70, 130, 190, 250, 299].map((r) => <circle key={r} cx="300" cy="300" r={r} />)}
        <path d="M300 1v598M1 300h598" />
      </svg>
    </span>
  );
}

/** Lo primero que se lee: cómo va todo, en una frase, y los próximos siete días. */
export function Heroe({nivel, frase, apoyo, operaciones, lista, ahora, zona}: {nivel: Nivel; frase: string; apoyo: string; operaciones: [string, string]; lista: Franja[]; ahora: Date; zona: string}) {
  const hoy = fechaLocal(ahora, zona);
  const dias = Array.from({length: 7}, (_, i) => {
    const fecha = sumarDias(hoy, i);
    return {fecha, ...partesDia(aUtc(fecha, '12:00', zona)!, zona), eventos: lista.filter((f) => fechaLocal(f.inicio, zona) === fecha)};
  });
  const punto = (f: Franja) => (f.estado === 'tentativa' ? 'border-[1.5px] border-[#98a4c0]' : NIVEL[f.nivel].punto);
  const {Icono, icono} = NIVEL[nivel];
  const abiertas = lista.reduce((s, f) => s + f.areas.reduce((n, a) => n + a.total - a.hechas, 0), 0);

  return (
    <section className="hoja overflow-hidden !rounded-[28px]">
      <div className="panel-azul relative overflow-hidden px-5 pt-6 pb-4 sm:px-8 sm:pt-9 sm:pb-5">
        <Radar vivo className="-top-64 -right-40 w-[600px]" />
        <div className="relative flex items-center gap-4 sm:gap-6">
          <span className={`flex size-14 shrink-0 items-center justify-center rounded-[18px] bg-white sm:size-[4.5rem] sm:rounded-[22px] ${icono}`} aria-hidden><Icono className="size-7 sm:size-9" strokeWidth={2} /></span>
          <div className="min-w-0">
            <h2 className="text-2xl leading-[1.15] font-medium tracking-[-0.035em] sm:text-[2.375rem]">{frase}</h2>
            <p className="mt-1.5 text-[0.9375rem] text-white/85 sm:text-base">{apoyo}</p>
          </div>
        </div>
        <p className="relative mt-5 flex items-start gap-3 border-t border-white/20 pt-4 text-sm text-white/90 sm:mt-7">
          <span className="luz relative mt-1.5 ml-0.5 size-2 shrink-0 rounded-full bg-[#6ff0b0]" aria-hidden />
          <span className="flex-1">{abiertas ? `Torre cuida ${abiertas} ${abiertas === 1 ? 'tarea' : 'tareas'} en ${lista.length} ${operaciones[lista.length === 1 ? 0 : 1].toLowerCase()}` : 'Torre está pendiente'}</span>
          <span className="shrink-0 text-white/85">{horaLocal(ahora, zona)}</span>
        </p>
      </div>
      <ol className="grid grid-cols-7 max-md:px-2 md:grid-cols-[1.12fr_repeat(5,1fr)_1.04fr]" aria-label="Próximos siete días">
        {dias.map((d, i) => (
          <li key={d.fecha} className={`min-w-0 pt-4 pb-4 text-center md:min-h-40 md:px-3 md:pb-5 md:text-left ${i ? 'md:border-l md:border-linea' : 'md:pl-7'} ${i === 6 ? 'md:pr-5' : ''}`}>
            <p className={`text-[0.8125rem] ${i ? 'text-tinta-2' : 'font-semibold text-azul'}`}>{i ? d.semana : 'hoy'}</p>
            <p className={`mx-auto mt-1 flex size-9 items-center justify-center rounded-full text-lg font-medium tracking-[-0.03em] md:mx-0 ${i ? 'md:-ml-1.5' : 'bg-azul text-white md:-ml-1'}`}>{d.numero}</p>
            <div className="mt-2 flex h-2 justify-center gap-1 md:hidden">
              {d.eventos.slice(0, 3).map((f) => <span key={f.id} className={`size-2 rounded-full ${punto(f)}`}><span className="sr-only">{f.titulo}</span></span>)}
            </div>
            <div className="mt-2.5 hidden space-y-1.5 md:block">
              {d.eventos.slice(0, 2).map((f) => (
                <Link key={f.id} href={`/panel/eventos/${f.id}`} className={`-mx-1.5 block rounded-xl px-2.5 py-2 transition-colors ${f.estado === 'tentativa' ? 'border border-dashed border-[#a9b5d0] hover:bg-suave' : 'bg-azul-suave hover:bg-[#dbe6ff]'}`}>
                  <span className="flex items-center gap-1.5 text-xs text-tinta-2"><span className={`size-2 rounded-full ${punto(f)}`} aria-hidden />{horaLocal(f.inicio, zona)}</span>
                  <span className="mt-0.5 line-clamp-2 text-[0.8125rem] leading-snug font-medium">{f.titulo}</span>
                </Link>
              ))}
              {d.eventos.length > 2 && <p className="text-xs text-tinta-2">y {d.eventos.length - 2} más</p>}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
