import {ETAPAS, type Etapa} from '@/nucleo/etapas.ts';
import {Estado} from '../estado.tsx';

const avanceDe = (luces: {estado: string}[]) => (luces.length ? luces.filter((l) => l.estado === 'verificada').length / luces.length : 0);

const NOMBRE: Record<Etapa, string> = {apartado: 'Apartado', preparando: 'Preparando', listo: 'Listo', en_curso: 'En curso', cobrado: 'Cobrado'};

/** Dónde va, como cuando se sigue un pedido. El tramo en marcha se llena con lo que ya está hecho. */
export function Etapas({v}: {v: {etapa: Etapa; completo: boolean; luces: {estado: string}[]}}) {
  const actual = ETAPAS.indexOf(v.etapa);
  const hecho = Math.round(avanceDe(v.luces) * 100);
  return (
    <ol className="@container grid grid-cols-[repeat(4,minmax(0,1fr))_auto]" aria-label="En qué va">
      {ETAPAS.map((e, i) => {
        const pasada = i < actual || (i === actual && v.completo);
        const aqui = i === actual && !v.completo;
        const preparando = aqui && e === 'preparando';
        return (
          <li key={e} className="relative" aria-current={aqui ? 'step' : undefined}>
            <span className="flex items-center" aria-hidden>
              <Estado luz={pasada ? 'hecha' : aqui ? 'activa' : 'vacio'} avance={preparando ? hecho / 100 : aqui ? 0.5 : 0} tamano={20} />
              {i < ETAPAS.length - 1 && <span className="mx-1.5 h-[3px] flex-1 overflow-hidden rounded-full bg-linea-2"><span className="block h-full rounded-full bg-tinta transition-[width] duration-500" style={{width: `${pasada ? 100 : preparando ? hecho : 0}%`}} /></span>}
            </span>
            {/* Si hay poco ancho se nombra solo la etapa actual; el porcentaje aparece cuando cabe. */}
            <span className={`mt-2 block text-[0.8125rem] whitespace-nowrap ${aqui ? 'font-medium text-tinta' : 'text-tinta-2 @max-md:sr-only'}`}>
              {e === 'cobrado' && aqui ? 'Por cobrar' : NOMBRE[e]}{preparando && <span className="font-normal text-tinta-2 @md:@max-2xl:hidden"> {hecho} %</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
