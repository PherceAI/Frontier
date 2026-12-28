import {IconoArea} from '@/componentes/area.tsx';
import {CaretDownIcon, CheckIcon} from '@/componentes/iconos.ts';
import {cuando} from '@/lib/fechas.ts';
import type {AreaDelEvento} from '@/nucleo/agenda.ts';

const corto = (n: string | null) => n?.split(' ')[0] ?? 'Alguien';

/** Quién hace qué, área por área: para coordinarse sin ir a preguntar. No sale en el papel. */
export function QuienHaceQue({areas, ahora, zona}: {areas: AreaDelEvento[]; ahora: Date; zona: string}) {
  if (!areas.length) return null;
  const como = (t: AreaDelEvento['tareas'][number]) => {
    const para = `para ${cuando(t.venceEn, ahora, zona)}`;
    return t.estado === 'lista' ? `Lista, la hizo ${corto(t.quien)}` : t.estado === 'tiene' ? `Va ${corto(t.quien)}, ${para}` : t.estado === 'pregunta' ? `Le pregunté a ${corto(t.quien)}, ${para}` : t.estado === 'ayuda' ? 'La está viendo Gerencia' : t.activaEn > ahora ? `Empieza ${cuando(t.activaEn, ahora, zona)}` : `Falta quien vaya, ${para}`;
  };
  return (
    <section className="no-papel mt-6" aria-labelledby="quien">
      <h2 id="quien" className="text-lg">Quién hace qué</h2>
      <div className="hoja mt-2 divide-y divide-linea overflow-hidden">
        {areas.map((a) => {
          const faltan = a.tareas.filter((t) => t.estado !== 'lista').length;
          return (
            <details key={a.clave} className="group">
              <summary className="flex items-center gap-3.5 px-4 py-3 hover:bg-suave">
                <IconoArea clave={a.clave} className="size-9" tamano={18} />
                <span className="min-w-0 flex-1"><span className="block leading-snug font-medium">{a.nombre}</span><span className="block text-[0.875rem] text-tinta-2">{!faltan ? 'Todo listo' : faltan === 1 ? 'Falta 1 cosa' : `Faltan ${faltan} cosas`}</span></span>
                <CaretDownIcon size={15} className="text-tinta-3 transition-transform duration-150 group-open:rotate-180" aria-hidden />
              </summary>
              <ul className="grid gap-2.5 px-4 pt-1 pb-4 pl-[4.125rem]">
                {a.tareas.map((t) => <li key={t.id} className="relative">{t.estado === 'lista' && <CheckIcon size={14} weight="bold" className="absolute top-1 -left-5 text-verde-tinta" aria-hidden />}<span className="block leading-snug">{t.titulo}</span><span className="block text-[0.875rem] text-tinta-2">{como(t)}</span></li>)}
              </ul>
            </details>
          );
        })}
      </div>
    </section>
  );
}
