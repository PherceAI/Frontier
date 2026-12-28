'use client';

import Link from 'next/link';
import {CalendarBlankIcon, CaretRightIcon, ListChecksIcon, PaperPlaneTiltIcon, SpeakerHighIcon, SpeakerSlashIcon} from '@/componentes/iconos.ts';
import {Salir} from '@/componentes/salir.tsx';
import {sobre} from '@/lib/textos.ts';
import {Hoja} from './hoja.tsx';

export interface EnOtra {app: string; nombre: string; color: string; url: string | null; texto: string; faltan: number}

/** Lo que le falta en las otras aplicaciones del hotel, contado por ellas. */
export function Otras({otras}: {otras: EnOtra[]}) {
  const faltan = otras.filter((o) => o.faltan);
  if (!faltan.length) return null;
  return (
    <>
      <h2 className="mt-6 text-lg first:mt-0">También te toca</h2>
      <ul className="mt-1 divide-y divide-linea">
        {faltan.map((o) => {
          const cuerpo = <><span className="flex size-10 shrink-0 items-center justify-center rounded-lg text-sm font-medium" style={{background: o.color, color: sobre(o.color)}} aria-hidden>{o.faltan}</span><span className="min-w-0 flex-1"><span className="block leading-snug font-medium">{o.texto}</span><span className="block text-[0.8125rem] text-tinta-2">En {o.nombre}</span></span></>;
          // Se abre en la app central, que es quien tiene su entrada a las demás.
          return <li key={o.app}>{o.url ? <a href={o.url} target="_top" className="flex items-center gap-3.5 py-3.5">{cuerpo}<CaretRightIcon size={15} className="text-tinta-3" aria-hidden /></a> : <div className="flex items-center gap-3.5 py-3.5">{cuerpo}</div>}</li>;
        })}
      </ul>
    </>
  );
}

/** Al tocar la cara de Torre: en qué puede ayudar a quien está trabajando. */
export function Companero({nombre, voz, puedePedir, alPedir, alVerMiDia, alCerrar}: {
  nombre: string; voz: {hayVoz: boolean; enVozAlta: boolean; cambiarVoz: () => void}; puedePedir: boolean; alPedir: () => void; alVerMiDia: () => void; alCerrar: () => void;
}) {
  const opcion = 'flex min-h-14 w-full items-center gap-3.5 rounded-lg border border-linea-2 px-4 text-left text-base font-medium transition-colors duration-100 hover:bg-suave';
  const icono = {size: 20, className: 'text-tinta-2', 'aria-hidden': true};
  return (
    <Hoja titulo={`¿En qué te ayudo, ${nombre}?`} alCerrar={alCerrar}>
      {puedePedir && <button type="button" className={opcion} onClick={alPedir}><PaperPlaneTiltIcon {...icono} /> Pedir algo</button>}
      <button type="button" className={opcion} onClick={alVerMiDia}><ListChecksIcon {...icono} /> Mi día</button>
      <Link href="/turno/eventos" className={opcion}><CalendarBlankIcon {...icono} /> Eventos</Link>
      {voz.hayVoz && <button type="button" className={opcion} aria-pressed={voz.enVozAlta} onClick={voz.cambiarVoz}>{voz.enVozAlta ? <SpeakerHighIcon {...icono} /> : <SpeakerSlashIcon {...icono} />} {voz.enVozAlta ? 'Dejar de hablarme en voz alta' : 'Háblame en voz alta'}</button>}
      <Salir conTexto className={opcion} />
    </Hoja>
  );
}
