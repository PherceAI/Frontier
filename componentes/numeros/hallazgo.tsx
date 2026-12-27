'use client';

import {useState} from 'react';
import type {Alguien} from '@/nucleo/consultas.ts';
import type {Hallazgo} from '@/nucleo/cruces.ts';
import {Orden, type AreaElegible} from '../orden.tsx';
import {CheckCircleIcon, EyeIcon} from '../iconos.ts';
import {Aviso} from '../ui.tsx';
import {Barras, Dos, Tabla, type Dia} from './barras.tsx';

/** Cómo se llegó a esto, sin letra pequeña. */
const PORQUE: Record<Hallazgo['tipo'], string> = {
  cambio: 'Comparo la última semana con las cuatro anteriores. Hoy no cuenta, porque no ha terminado. Solo lo digo si la diferencia es más grande que el vaivén normal entre un día y otro.',
  juntos: 'Separo los días en dos grupos y comparo cómo fue cada uno. Que dos cosas coincidan no prueba que una traiga la otra: es una pista para mirar, no una sentencia.',
};

/** Un ojo para lo que conviene mirar, un visto para lo que mejoró. */
export function IconoHallazgo({bueno}: {bueno: Hallazgo['bueno']}) {
  const Icono = bueno ? CheckCircleIcon : EyeIcon;
  return <span className={`flex size-7 shrink-0 items-center justify-center rounded-lg ${bueno ? 'bg-verde-suave text-verde-tinta' : 'bg-amarillo-suave text-amarillo-tinta'}`} aria-hidden><Icono size={16} /></span>;
}

/** Algo que se ve al juntar los números: qué es, el dibujo que lo muestra, y cómo pedir que alguien lo revise. */
export function TarjetaHallazgo({h, dias, encargado, areas, gente, zona, ahora}: {h: Hallazgo; dias: Dia[]; /** Quién lo está viendo ya. */ encargado: string | null; areas: AreaElegible[]; gente: Alguien[]; zona: string; ahora: Date}) {
  const [abierto, setAbierto] = useState<'orden' | 'porque' | 'dias' | null>(null);
  const [aviso, setAviso] = useState<{ok: boolean; texto: string} | null>(null);
  const abrir = (que: typeof abierto) => () => setAbierto(abierto === que ? null : que);
  const alerta = h.bueno === false;
  return (
    <li id={h.clave} className="hoja flex scroll-my-24 flex-col p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <IconoHallazgo bueno={h.bueno} />
        <div className="min-w-0 pt-0.5">
          <h3 className="text-[0.9375rem] text-pretty">{h.titulo}</h3>
          <p className="mt-1 text-pretty">{h.dice}</p>
          {h.puede && <p className="mt-1 text-[0.875rem] text-pretty text-tinta-2">{h.puede}</p>}
        </div>
      </div>
      <div className="mt-4 mb-3">{h.tipo === 'juntos' ? <Dos compara={h.compara} alerta={alerta} /> : <Barras dias={dias} siempre={h.compara[1]} alerta={alerta} />}</div>
      <div className="mt-auto flex flex-wrap items-center gap-x-1.5 gap-y-1 [&>.boton+.quieto]:ml-1 [&>.quieto:first-child]:-ml-1.5">
        {!h.bueno && (encargado ? <p className="mr-1 text-[0.875rem] font-medium">Ya lo está viendo {encargado}</p> : <button type="button" className="boton boton-chico" aria-expanded={abierto === 'orden'} onClick={abrir('orden')}>Pedir revisión</button>)}
        <button type="button" className="quieto" aria-expanded={abierto === 'porque'} onClick={abrir('porque')}>¿Por qué?</button>
        {dias.length > 0 && <button type="button" className="quieto" aria-expanded={abierto === 'dias'} onClick={abrir('dias')}>Ver los días</button>}
      </div>
      {abierto === 'porque' && <p className="entra mt-2 text-[0.8125rem] text-pretty text-tinta-2">{PORQUE[h.tipo]}</p>}
      {abierto === 'dias' && <div className="entra mt-2 max-h-64 overflow-y-auto"><Tabla dias={dias} titulo={h.titulo} /></div>}
      {abierto === 'orden' && (
        <div className="entra mt-4 border-t border-linea pt-4">
          {h.dinero && <p className="mb-3 text-[0.8125rem] text-pretty text-tinta-2">Los montos no van en la orden: solo los ven Gerencia y Dirección.</p>}
          <Orden id={`n-${h.clave}`} areas={areas} gente={gente} zona={zona} ahora={ahora} alLograr={(texto) => { setAbierto(null); setAviso({ok: true, texto}); }} alCerrar={() => setAbierto(null)}
            inicial={{titulo: h.orden, detalle: [!h.dinero && h.dice, h.puede].filter(Boolean).join(' ').slice(0, 400), areaId: areas.find((a) => a.clave === h.area)?.id, origen: `cruce:${h.clave}`}} />
        </div>
      )}
      <Aviso aviso={aviso} />
    </li>
  );
}
