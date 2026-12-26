import Link from 'next/link';
import type {Hallazgo} from '@/nucleo/cruces.ts';
import {CaretRightIcon} from '../iconos.ts';
import {IconoHallazgo} from '../numeros/hallazgo.tsx';

const CABEN = 3;

/** Lo que ninguna aplicación ve sola. Aquí va lo que cambió; el detalle y los dibujos, en Números. */
export function Juntas({hallazgos}: {hallazgos: Hallazgo[]}) {
  const nuevos = hallazgos.filter((h) => h.estado === 'distinto');
  const listos = hallazgos.filter((h) => h.estado !== 'pocos').length;
  if (!hallazgos.length) return null;
  return (
    <section aria-label="Lo que se ve al juntarlas" className="mt-8">
      <div className="mb-3 flex items-baseline justify-between gap-4"><h2 className="text-lg">Lo que se ve al juntarlas</h2><Link href="/torre/numeros" className="enlace shrink-0 text-[0.8125rem]">Ver los números</Link></div>
      {nuevos.length ? (
        <ul className="hoja divide-y divide-linea">
          {nuevos.slice(0, CABEN).map((h) => (
            <li key={h.clave}>
              <Link href={`/torre/numeros#${h.clave}`} className="flex items-start gap-3 px-4 py-3.5 hover:bg-suave sm:px-5">
                <IconoHallazgo bueno={h.bueno} />
                <span className="min-w-0 flex-1 pt-0.5"><b className="block leading-snug">{h.titulo}</b><span className="mt-0.5 block text-[0.875rem] text-pretty text-tinta-2">{h.dice}</span></span>
                <CaretRightIcon size={14} className="mt-2 shrink-0 text-tinta-3" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      ) : <p className="hoja p-4 text-tinta-2 sm:p-5">{listos ? `Comparo ${listos} ${listos === 1 ? 'cosa' : 'cosas'} entre las aplicaciones y todo va como siempre.` : 'Todavía junto días para poder comparar. Cuando haya algo que valga la pena, lo digo aquí.'}</p>}
    </section>
  );
}
