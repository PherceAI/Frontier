import Link from 'next/link';
import type {Franja} from '@/nucleo/consultas.ts';
import type {Clase} from '@/nucleo/reglas.ts';
import {faltan, lapso} from '@/lib/fechas.ts';
import {CalendarBlankIcon, SuitcaseRollingIcon} from './iconos.ts';
import {Luces} from './luces.tsx';

interface Props {
  lista: Franja[];
  ahora: Date;
  zona: string;
  cantidad: string;
  clases: Clase[];
}

/** Lo que viene, una reserva por fila: cuándo, cómo va y un punto por tarea. */
export const Pases = ({lista, ahora, zona, cantidad, clases}: Props) => (
  <ul className="hoja divide-y divide-linea overflow-hidden">
    {lista.map((f) => {
      const clase = clases.find((c) => c.clave === f.clase);
      const Dibujo = clase?.estadia ? SuitcaseRollingIcon : CalendarBlankIcon;
      const problema = f.luces.some((l) => l.trabada && l.estado !== 'verificada');
      const debe = f.fin < ahora && f.pagadoCentavos < f.totalCentavos;
      return (
        <li key={f.id}>
          <Link href={`/panel/eventos/${f.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5 transition-colors duration-100 hover:bg-suave">
            <span className="ficha flex size-9 shrink-0 items-center justify-center rounded-lg" aria-hidden><Dibujo size={19} /></span>
            <span className="min-w-0 flex-1 basis-60">
              <span className="block truncate font-medium">{f.titulo}</span>
              <span className="block truncate text-[0.8125rem] text-tinta-2"><span className="inline-block first-letter:uppercase">{lapso(f.inicio, f.fin, ahora, zona)}</span>. {[...f.recursos, `${f.cantidad} ${cantidad.toLowerCase()}`].join(', ')}</span>
            </span>
            {f.estado === 'tentativa' ? <span className="text-[0.8125rem] text-tinta-2">Sin confirmar, vence {faltan(f.expiraEn!, ahora)}</span>
              : <span className={`truncate text-[0.8125rem] ${problema || debe ? 'font-medium text-naranja-tinta' : 'text-tinta-2'}`}>{debe ? 'Terminó y falta cobrar' : problema ? f.motivo : f.fin < ahora ? 'Terminó' : 'Va a tiempo'}</span>}
            <Luces luces={f.luces} className="w-32 justify-end max-sm:w-full max-sm:justify-start" />
          </Link>
        </li>
      );
    })}
  </ul>
);
