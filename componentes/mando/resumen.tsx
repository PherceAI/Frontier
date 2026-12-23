import Link from 'next/link';
import {dinero} from '@/lib/dinero.ts';
import {faltan, lapso} from '@/lib/fechas.ts';
import type {Franja} from '@/nucleo/consultas.ts';
import type {Etapa} from '@/nucleo/etapas.ts';
import type {Clase} from '@/nucleo/reglas.ts';
import {Cuenta} from '../cuenta.tsx';
import {ArrowUpRightIcon, XIcon} from '../iconos.ts';
import {luzDe} from '../luces.tsx';
import {Barra, Medidor} from '../medidor.tsx';
import {Protagonista} from '../tablero.tsx';
import {Etapas} from './etapas.tsx';
import {dibujoDeClase} from './pista.tsx';

type EnRuta = Franja & {etapa: Etapa; completo: boolean};

/** Lo que hay que mirar primero: lo próximo que ocurre o la reserva elegida, con su recorrido como el de un pedido. */
export function Foco({v, clase, cantidad, ahora, zona, alSoltar}: {v: EnRuta; clase: Clase | undefined; cantidad: string; ahora: Date; zona: string; alSoltar: (() => void) | null}) {
  const Dibujo = dibujoDeClase(clase);
  const antes = v.inicio > ahora;
  return (
    <Protagonista className="flex flex-col p-5">
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white/12" aria-hidden><Dibujo size={20} /></span>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-lg font-medium" title={v.titulo}>{v.titulo}</h2>
          <p className="text-[0.8125rem] text-tinta-2 sm:truncate"><span className="inline-block first-letter:uppercase">{lapso(v.inicio, v.fin, ahora, zona)}</span>, {v.cantidad} {cantidad.toLowerCase()}</p>
        </div>
        {alSoltar ? <button type="button" onClick={alSoltar} aria-label="Ver todo" title="Ver todo" className="boton boton-icono -mt-1 -mr-1"><XIcon size={18} /></button>
          : <Link href={`/panel/eventos/${v.id}`} aria-label={`Abrir ${v.titulo}`} className="boton boton-icono -mt-1 -mr-1"><ArrowUpRightIcon size={18} /></Link>}
      </div>
      <p className="mt-5 mb-6 flex items-baseline gap-2">
        {antes || v.fin > ahora ? <><Cuenta hasta={antes ? v.inicio : v.fin} ahora={ahora} className="text-[2.25rem] leading-none tracking-[-0.03em]" /><span className="text-tinta-2">{antes ? 'para empezar' : 'para terminar'}</span></>
          : <span className="text-[2.25rem] leading-none font-medium tracking-[-0.03em]">Terminó {faltan(v.fin, ahora)}</span>}
      </p>
      <div className="mt-auto"><Etapas v={v} /></div>
    </Protagonista>
  );
}

/** Cuánto del trabajo está listo, cuánto va atrasado y cuánto falta. */
export function Avance({vuelos}: {vuelos: Pick<Franja, 'luces'>[]}) {
  const luces = vuelos.flatMap((v) => v.luces);
  if (!luces.length) return <section className="hoja flex min-w-0 flex-col p-4 sm:p-5"><h2 className="text-[0.9375rem]">Tareas</h2><p className="my-auto text-tinta-2">Se reparten solas al confirmar.</p></section>;
  const cuenta = (...cuales: string[]) => luces.filter((l) => cuales.includes(luzDe(l))).length;
  const [hechas, marcha, revisar, mal] = [cuenta('hecha'), cuenta('activa'), cuenta('amarillo'), cuenta('naranja', 'rojo')];
  return (
    <section className="hoja flex min-w-0 flex-col p-4 sm:p-5">
      <h2 className="text-[0.9375rem]">Tareas listas</h2>
      <Medidor total={luces.length} className="mx-auto mt-3 w-full max-w-44"
        tramos={[{n: hechas, color: 'var(--color-marca)'}, {n: marcha, color: 'var(--color-marca-linea)'}, {n: revisar, color: 'var(--color-amarillo)'}, {n: mal, color: 'var(--color-naranja)'}]}>
        <p className="text-[1.75rem] leading-none font-medium tracking-[-0.03em]">{Math.round((hechas / luces.length) * 100)}<span className="text-base text-tinta-2"> %</span></p>
      </Medidor>
      <p className="mt-auto flex flex-wrap justify-between gap-x-2 pt-3 text-[0.8125rem] text-tinta-2"><span>{hechas} de {luces.length}</span>{mal > 0 ? <span className="font-medium text-naranja-tinta">{mal} con problema</span> : revisar > 0 ? <span className="font-medium text-amarillo-tinta">{revisar} por revisar</span> : <span>A tiempo</span>}</p>
    </section>
  );
}

/** Cuánto se acordó, cuánto entró y cuánto falta. Una reserva sin confirmar todavía no es deuda. */
export function Cobro({vuelos}: {vuelos: Pick<Franja, 'totalCentavos' | 'pagadoCentavos'>[]}) {
  const total = vuelos.reduce((s, v) => s + v.totalCentavos, 0);
  const pagado = vuelos.reduce((s, v) => s + Math.min(v.pagadoCentavos, v.totalCentavos), 0);
  return (
    <section className="hoja flex min-w-0 flex-col p-4 sm:p-5">
      <h2 className="text-[0.9375rem]">Por cobrar</h2>
      <p className="mt-3 text-[1.75rem] leading-none font-medium tracking-[-0.03em]">{dinero(total - pagado)}</p>
      <p className="mt-1.5 text-[0.8125rem] text-tinta-2">de {dinero(total)} acordados</p>
      <Barra parte={total ? pagado / total : 0} className="mt-auto h-7 max-lg:mt-5 !rounded-xl [&>span]:!rounded-xl" />
      <p className="mt-3 text-[0.8125rem] text-tinta-2">{total ? Math.round((pagado / total) * 100) : 0} % recibido</p>
    </section>
  );
}
