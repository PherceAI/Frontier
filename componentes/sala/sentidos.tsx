import {faltan} from '@/lib/fechas.ts';
import type {Fuente} from '@/nucleo/fuentes.ts';
import {PlugsConnectedIcon} from '../iconos.ts';

const LUZ = {bien: 'bg-verde', atencion: 'bg-amarillo', urgente: 'bg-naranja'};

/** Las otras aplicaciones, contando cómo van. Si una calla se ve apagada, con la hora de lo último que dijo. */
export function Sentidos({fuentes, ahora}: {fuentes: Fuente[]; ahora: Date}) {
  return (
    <section aria-label="Las otras aplicaciones">
      <h2 className="mb-3 text-base">Lo que cuentan las otras aplicaciones</h2>
      {fuentes.length ? (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {fuentes.map((f) => {
            const viva = f.estado === 'viva';
            return (
              <li key={f.clave} className="hoja flex flex-col p-4">
                <div className="flex items-center gap-2">
                  <span className={`size-2 rounded-full ${viva ? LUZ[f.pulso!.nivel] : 'bg-apagado'}`} aria-hidden />
                  <h3 className="min-w-0 flex-1 truncate text-[0.9375rem]">{f.nombre}</h3>
                  <span className="text-xs text-tinta-3">{viva ? 'En vivo' : f.estado === 'nueva' ? 'Sin conectar' : f.vistaEn ? `Calló ${faltan(f.vistaEn, ahora)}` : 'No contesta'}</span>
                </div>
                {f.pulso ? (
                  <div className={viva ? '' : 'opacity-60'}>
                    <p className="mt-2 leading-snug text-pretty">{f.pulso.frase}</p>
                    {f.pulso.cifras.length > 0 && <dl className="mt-3 flex flex-wrap gap-x-5 gap-y-2.5 border-t border-linea pt-3">{f.pulso.cifras.slice(0, 3).map((c) => <div key={c.nombre} className="flex min-w-0 flex-col-reverse justify-end"><dt className="text-xs leading-tight text-tinta-2">{c.nombre}</dt><dd className={`text-lg leading-tight font-medium tracking-[-0.02em] ${c.nivel === 'urgente' ? 'text-naranja-tinta' : c.nivel === 'atencion' ? 'text-amarillo-tinta' : ''}`}>{c.valor}</dd></div>)}</dl>}
                  </div>
                ) : <p className="mt-2 text-tinta-2">{f.estado === 'nueva' ? 'Todavía no le cuenta a Torre cómo va.' : 'Torre no logra oírla. Sigue intentando.'}</p>}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="hoja flex items-start gap-3 p-5 text-tinta-2"><PlugsConnectedIcon size={20} className="shrink-0" aria-hidden /> Torre todavía no oye a las otras aplicaciones. Cuando la app central las conecte, aquí cuentan cómo van.</p>
      )}
    </section>
  );
}
