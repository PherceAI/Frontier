import Link from 'next/link';
import type {Vuelo} from '@/nucleo/mando.ts';
import type {Clase} from '@/nucleo/reglas.ts';
import {aUtc, fechaLocal, partesDia, sumarDias, variosDias} from '@/lib/fechas.ts';
import {Estado, type EstadoLuz} from '../estado.tsx';
import {CalendarBlankIcon, SuitcaseRollingIcon, type Icon} from '../iconos.ts';
import {avanceDe} from './mapa.tsx';

export const DIAS = 10;
const CARRILES = 5;

export const dibujoDeClase = (clase: Clase | undefined): Icon => (clase?.estadia ? SuitcaseRollingIcon : CalendarBlankIcon);

/** El tono de cada tipo de reserva: las estadías en verde, lo demás en índigo. */
export const tonoDeClase = (clase: Pick<Clase, 'estadia'> | undefined) => ({'--h': clase?.estadia ? 160 : 280}) as React.CSSProperties;

/** En qué va una reserva, con el mismo reloj que usan las tareas. */
export function relojDe(v: Vuelo): EstadoLuz {
  if (v.luces.some((l) => l.estado !== 'verificada' && (l.nivel === 'naranja' || l.nivel === 'rojo'))) return v.nivel === 'rojo' ? 'rojo' : 'naranja';
  return v.etapa === 'apartado' ? 'luego' : v.etapa === 'cobrado' ? 'amarillo' : v.etapa === 'listo' ? 'hecha' : 'activa';
}

/** Cada reserva ocupa sus días reales y se va llenando con lo que ya está listo. Si dura poco, el nombre va al lado. */
function Tramo({v, clase, elegido, alElegir, afuera, className = '', style}: {v: Vuelo; clase: Clase | undefined; elegido: boolean; alElegir: () => void; afuera?: {lado: 'izquierda' | 'derecha'; parte: number}; className?: string; style?: React.CSSProperties}) {
  const Dibujo = dibujoDeClase(clase);
  const luz = relojDe(v);
  const hecho = Math.round(avanceDe(v.luces) * 100);
  const apartado = v.etapa === 'apartado';
  const terminado = v.etapa === 'cobrado';
  return (
    <button type="button" onClick={alElegir} aria-pressed={elegido} style={{...tonoDeClase(clase), ...style}} title={v.titulo}
      aria-label={`${clase?.nombre ?? ''} ${v.titulo}: ${apartado ? 'sin confirmar' : terminado ? 'terminó, falta cobrar' : `${hecho} % listo`}${luz === 'naranja' || luz === 'rojo' ? ', requiere atención' : ''}`}
      className={`tono vuelo flex min-w-0 items-center gap-1.5 text-left ${afuera?.lado === 'izquierda' ? 'flex-row-reverse text-right' : ''} ${className}`}>
      <span className={`tramo ${apartado ? 'tramo-apartado' : terminado ? 'tramo-terminado' : ''}`} style={afuera ? {flex: `0 0 calc(${afuera.parte * 100}% - 0.1875rem)`} : {flex: '1 1 0'}}>
        <span className="lleno" style={{width: `${hecho}%`}} aria-hidden />
        <Dibujo size={16} className="shrink-0" aria-hidden />
        <span className="min-w-0 flex-1 truncate">{!afuera && v.titulo}</span>
        <Estado luz={luz} avance={terminado ? 0 : avanceDe(v.luces)} tamano={16} />
      </span>
      {afuera && <span className="min-w-0 flex-1 truncate text-[0.8125rem] font-medium">{v.titulo}</span>}
    </button>
  );
}

interface Props {
  vuelos: Vuelo[];
  clases: Clase[];
  ahora: Date;
  zona: string;
  desde: number;
  elegido: string | null;
  alElegir: (id: string) => void;
}

/** Los próximos días como una pista: de un vistazo, qué viene, cuánto dura y qué se cruza. */
export function Pista({vuelos, clases, ahora, zona, desde, elegido, alElegir}: Props) {
  const hoy = fechaLocal(ahora, zona);
  const primero = sumarDias(hoy, desde);
  const dias = Array.from({length: DIAS}, (_, i) => sumarDias(primero, i));
  const columna = (d: Date) => Math.round((Date.parse(fechaLocal(d, zona)) - Date.parse(primero)) / 86_400_000);
  const libre: number[] = [];
  const puestos = vuelos.map((v) => {
    // Lo que ya terminó y sigue abierto se queda en hoy: es de hoy que hay que resolverlo.
    const a = v.fin < ahora ? columna(ahora) : columna(v.inicio);
    const b = Math.max(a, variosDias(v.inicio, v.fin) && v.fin > ahora ? columna(v.fin) : a);
    return {v, a: Math.max(0, a), b: Math.min(DIAS - 1, b)};
  }).filter(({a, b}) => b >= 0 && a < DIAS).sort((x, y) => x.a - y.a || y.b - x.b).map(({v, a, b}) => {
    const dura = b - a + 1;
    // El nombre toma la columna de al lado; en el borde derecho, la de la izquierda.
    const afuera = dura > 2 ? undefined : {lado: b + 1 < DIAS ? ('derecha' as const) : ('izquierda' as const), parte: dura / (dura + 1)};
    const izq = afuera?.lado === 'izquierda' ? a - 1 : a;
    const der = afuera?.lado === 'derecha' ? b + 1 : b;
    let carril = libre.findIndex((hasta) => hasta < izq);
    if (carril < 0) carril = libre.length;
    libre[carril] = der;
    return {v, izq, der, carril, afuera};
  });
  const carriles = Math.max(3, Math.min(CARRILES, libre.length));
  const ocultos = puestos.filter((p) => p.carril >= carriles).length;
  const clase = (v: Vuelo) => clases.find((c) => c.clave === v.clase);

  return (
    <>
      <div className="relative hidden md:block" role="group" aria-label="Los próximos días">
        <div className="grid" style={{gridTemplateColumns: `repeat(${DIAS}, minmax(0, 1fr))`, gridTemplateRows: `2.5rem repeat(${carriles}, 2.375rem) 0.625rem`}}>
          {dias.map((d, i) => {
            const p = partesDia(aUtc(d, '12:00', zona)!, zona);
            return (
              <span key={d} className={`row-[1/-1] border-linea pt-1 pl-2 text-[0.8125rem] text-tinta-2 ${i ? 'border-l' : ''} ${d === hoy ? 'rounded-xl bg-suave' : ''}`} style={{gridColumn: i + 1}} aria-hidden>
                {d === hoy ? <span className="-ml-0.5 inline-flex h-6 items-center rounded-full bg-bosque px-2.5 font-medium text-white">Hoy {p.numero}</span> : <span className="inline-flex h-6 items-center gap-1">{p.semana} <span className="font-medium text-tinta">{p.numero}</span></span>}
              </span>
            );
          })}
          {puestos.filter((p) => p.carril < carriles).map(({v, izq, der, carril, afuera}) => (
            <Tramo key={v.id} v={v} clase={clase(v)} elegido={elegido === v.id} alElegir={() => alElegir(v.id)} afuera={afuera} className="mx-1 my-[0.1875rem]" style={{gridColumn: `${izq + 1} / ${der + 2}`, gridRow: carril + 2}} />
          ))}
        </div>
        {ocultos > 0 && <Link href="/panel/calendario" className="enlace absolute right-1 bottom-0 bg-papel text-[0.8125rem]">{ocultos} más</Link>}
      </div>
      {/* Teléfono: lo próximo, una fila por reserva, sin desplazamiento lateral. */}
      <ul className="grid gap-2 md:hidden">
        {vuelos.slice(0, 5).map((v) => {
          const p = partesDia(v.inicio, zona);
          return <li key={v.id} className="grid grid-cols-[3.25rem_minmax(0,1fr)] items-center gap-2 text-[0.8125rem]"><span className="text-tinta-2">{p.semana} <span className="text-tinta">{p.numero}</span></span><Tramo v={v} clase={clase(v)} elegido={elegido === v.id} alElegir={() => alElegir(v.id)} className="h-11" /></li>;
        })}
      </ul>
    </>
  );
}
