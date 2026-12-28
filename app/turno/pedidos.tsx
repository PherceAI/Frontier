'use client';

import {useState} from 'react';
import {accionNoLlego, accionRecibir, accionRetirar} from '@/app/acciones.ts';
import {BuildingsIcon, CaretDownIcon, CaretRightIcon, CheckIcon} from '@/componentes/iconos.ts';
import {Avatar, Aviso} from '@/componentes/ui.tsx';
import {usarAccion} from '@/componentes/usar-accion.ts';
import type {ComoVa} from '@/lib/pedido.ts';

export interface Pedido {id: string; titulo: string; plazo: string; abierto: boolean; va: ComoVa; pasos: {hora: string; texto: string}[]}

/** El que espera algo de esta persona; si ninguno, el último que pidió. */
export const elDeAhora = (pedidos: Pedido[], elegido: string | null = null) => pedidos.find((p) => p.va.pregunta) ?? pedidos.find((p) => p.id === elegido) ?? pedidos[0] ?? null;

/** Lo que pidió: quién lo tiene, qué ha pasado y, al final, si llegó. */
export function Pedidos({pedidos, elegido, alElegir}: {pedidos: Pedido[]; elegido: string | null; alElegir: (id: string) => void}) {
  const p = elDeAhora(pedidos, elegido);
  if (!p) return null;
  return (
    <>
      <Uno key={p.id} p={p} />
      {pedidos.length > 1 && (
        <ul className="hoja divide-y divide-linea overflow-hidden" aria-label="Lo demás que pediste">
          {pedidos.filter((x) => x !== p).map((x) => (
            <li key={x.id}>
              <button type="button" className="flex w-full items-center gap-3 px-4 py-3.5 text-left hover:bg-suave" onClick={() => alElegir(x.id)}>
                <span className="min-w-0 flex-1"><span className="block leading-snug font-medium">{x.titulo}</span><span className="block text-[0.875rem] text-tinta-2">{x.va.mano.titulo}</span></span>
                <CaretRightIcon size={16} className="text-tinta-3" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function Uno({p}: {p: Pedido}) {
  const [quitar, setQuitar] = useState(false);
  const {ocupado, aviso, correr} = usarAccion();
  const {mano, pregunta} = p.va;
  return (
    <section aria-label={p.titulo}>
      <h1 className="!text-[1.625rem]">{p.titulo}</h1>
      <p className="mt-1 text-tinta-2">Para {p.plazo}.</p>
      <div className="hoja mt-4 flex items-center gap-3.5 px-4 py-3.5">
        {mano.nombre ? <Avatar nombre={mano.nombre} className={`size-11 text-sm ${p.va.animo === 'busca' ? '' : '!bg-tinta !text-papel'}`} /> : <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-gris"><BuildingsIcon size={20} aria-hidden /></span>}
        <span className="min-w-0 flex-1"><span className="block text-base leading-snug font-medium">{mano.titulo}</span><span className="block text-[0.875rem] text-tinta-2">{mano.detalle}</span></span>
      </div>
      {pregunta === 'llego' && (
        <div className="mt-3 grid gap-2.5">
          <button type="button" className="boton boton-marca boton-grande" disabled={ocupado} onClick={() => correr(() => accionRecibir(p.id))}><CheckIcon size={17} weight="bold" aria-hidden /> Sí, gracias</button>
          <button type="button" className="boton boton-2 boton-grande" disabled={ocupado} onClick={() => correr(() => accionNoLlego(p.id))}>No ha llegado</button>
        </div>
      )}
      {pregunta === 'enterado' && <button type="button" className="boton boton-marca boton-grande mt-3 w-full" disabled={ocupado} onClick={() => correr(() => accionRecibir(p.id))}>Entendido</button>}
      <Aviso aviso={aviso} />
      <details className="mt-2">
        <summary className="quieto -ml-1.5">Todo lo que pasó <CaretDownIcon size={14} aria-hidden /></summary>
        <ol className="mt-1 grid gap-2 pb-2">
          {p.pasos.map((x, i) => <li key={i} className={`grid grid-cols-[3.25rem_minmax(0,1fr)] text-[0.9375rem] ${i ? 'text-tinta-2' : ''}`}><span>{x.hora}</span><span>{x.texto}</span></li>)}
        </ol>
        {/* Retirarlo es definitivo y casi nunca hace falta: va guardado y se confirma. */}
        {p.abierto && (quitar
          ? <div className="entra flex flex-wrap items-center gap-2 pb-2"><span className="basis-full">¿Ya no lo necesitas?</span><button type="button" className="boton boton-chico" disabled={ocupado} onClick={() => correr(() => accionRetirar(p.id))}>Sí, ya no hace falta</button><button type="button" className="boton boton-2 boton-chico" onClick={() => setQuitar(false)}>Lo necesito</button></div>
          : <button type="button" className="quieto -ml-1.5" onClick={() => setQuitar(true)}>Ya no hace falta</button>)}
      </details>
    </section>
  );
}
