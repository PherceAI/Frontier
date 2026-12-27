'use client';

import {useEffect, useRef, useState} from 'react';
import {accionRetirar} from '@/app/acciones.ts';
import {IconoArea} from '@/componentes/area.tsx';
import {CaretLeftIcon, CaretRightIcon, ListChecksIcon, PaperPlaneTiltIcon, SpeakerHighIcon, SpeakerSlashIcon, XIcon} from '@/componentes/iconos.ts';
import {Orden, type AreaElegible} from '@/componentes/orden.tsx';
import {Dicho, Ser, type EstadoSer} from '@/componentes/ser.tsx';
import {Aviso} from '@/componentes/ui.tsx';
import {usarAccion} from '@/componentes/usar-accion.ts';
import {sobre} from '@/lib/textos.ts';

export interface EnOtra {app: string; nombre: string; color: string; url: string | null; texto: string; faltan: number}
export interface Pedido {id: string; titulo: string; area: string; areaClave: string; plazo: string; estado: string}

/** Lo que le falta en las otras aplicaciones del hotel, contado por ellas. */
export function Otras({otras}: {otras: EnOtra[]}) {
  const faltan = otras.filter((o) => o.faltan);
  if (!faltan.length) return null;
  return (
    <section className="hoja p-5">
      <h2 className="text-lg">También te toca</h2>
      <ul className="mt-1 divide-y divide-linea">
        {faltan.map((o) => {
          const cuerpo = <><span className="flex size-10 shrink-0 items-center justify-center rounded-lg text-sm font-medium" style={{background: o.color, color: sobre(o.color)}} aria-hidden>{o.faltan}</span><span className="min-w-0 flex-1"><span className="block leading-snug font-medium">{o.texto}</span><span className="block text-[0.8125rem] text-tinta-2">En {o.nombre}</span></span></>;
          // Se abre en la app central, que es quien tiene su entrada a las demás.
          return <li key={o.app}>{o.url ? <a href={o.url} target="_top" className="flex items-center gap-3.5 py-3.5">{cuerpo}<CaretRightIcon size={15} className="text-tinta-3" aria-hidden /></a> : <div className="flex items-center gap-3.5 py-3.5">{cuerpo}</div>}</li>;
        })}
      </ul>
    </section>
  );
}

function MisPedidos({pedidos}: {pedidos: Pedido[]}) {
  const {ocupado, aviso, correr} = usarAccion();
  if (!pedidos.length) return null;
  return (
    <section className="mt-6">
      <h3 className="text-[0.9375rem]">Lo que pediste</h3>
      <ul className="mt-1 divide-y divide-linea">
        {pedidos.map((p) => (
          <li key={p.id} className="flex items-center gap-3 py-3">
            <IconoArea clave={p.areaClave} />
            <span className="min-w-0 flex-1"><span className="block leading-snug font-medium">{p.titulo}</span><span className="block text-[0.8125rem] text-tinta-2">{p.estado}. Para {p.plazo}</span></span>
            <button type="button" className="boton boton-2 boton-chico" disabled={ocupado} aria-label={`Ya no hace falta ${p.titulo}`} onClick={() => correr(() => accionRetirar(p.id))}>Retirar</button>
          </li>
        ))}
      </ul>
      <Aviso aviso={aviso} />
    </section>
  );
}

/** Al tocar a Torre: en qué puede ayudar a quien está trabajando. */
export function Companero({abierto, alCerrar, estado, nombre, voz, areas, pedidos, cuantas, zona, ahora, alVerTodas, alLograr}: {
  abierto: boolean; alCerrar: () => void; estado: EstadoSer; nombre: string; voz: {hayVoz: boolean; enVozAlta: boolean; cambiarVoz: () => void};
  areas: AreaElegible[]; pedidos: Pedido[]; cuantas: number; zona: string; ahora: Date; alVerTodas: () => void; alLograr: (texto: string) => void;
}) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const [pide, setPide] = useState(false);
  useEffect(() => { if (abierto) dialogo.current?.showModal(); else dialogo.current?.close(); }, [abierto]);
  const opcion = 'flex min-h-14 w-full items-center gap-3.5 rounded-lg border border-linea-2 px-4 text-left text-base font-medium transition-colors duration-100 hover:bg-suave';
  return (
    <dialog ref={dialogo} aria-label="Torre" onClick={(e) => e.target === e.currentTarget && alCerrar()} onClose={() => { setPide(false); alCerrar(); }}
      className="cajon fixed inset-x-0 top-auto bottom-0 mx-auto mt-auto mb-0 max-h-[92dvh] w-full max-w-lg overflow-y-auto overscroll-contain rounded-t-3xl bg-papel text-tinta sm:bottom-4 sm:rounded-3xl">
      {abierto && (
        <div className="px-5 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          <div className="flex items-center gap-3.5">
            {pide ? <button type="button" className="boton boton-icono -ml-2" aria-label="Volver" onClick={() => setPide(false)}><CaretLeftIcon size={18} weight="bold" aria-hidden /></button> : <Ser estado={estado} className="size-16" />}
            <p className="min-w-0 flex-1 text-lg leading-snug font-medium text-balance">{pide ? 'Pedir algo a otra área' : <Dicho texto={`¿En qué te ayudo, ${nombre}?`} />}</p>
            <button type="button" aria-label="Cerrar" className="boton boton-icono self-start" onClick={alCerrar}><XIcon size={18} weight="bold" aria-hidden /></button>
          </div>
          {pide ? <div className="entra mt-4"><Orden id="pedido" jefe={false} areas={areas} gente={[]} zona={zona} ahora={ahora} alLograr={alLograr} /></div> : (
            <>
              <div className="mt-4 grid gap-2">
                <button type="button" className={opcion} onClick={() => setPide(true)}><PaperPlaneTiltIcon size={20} className="text-tinta-2" aria-hidden /> Pedir algo a otra área</button>
                {cuantas > 0 && <button type="button" className={opcion} onClick={alVerTodas}><ListChecksIcon size={20} className="text-tinta-2" aria-hidden /> Ver todo lo de hoy</button>}
                {voz.hayVoz && <button type="button" className={opcion} aria-pressed={voz.enVozAlta} onClick={voz.cambiarVoz}>{voz.enVozAlta ? <SpeakerHighIcon size={20} className="text-tinta-2" aria-hidden /> : <SpeakerSlashIcon size={20} className="text-tinta-2" aria-hidden />} {voz.enVozAlta ? 'Dejar de hablarme en voz alta' : 'Háblame en voz alta'}</button>}
              </div>
              <MisPedidos pedidos={pedidos} />
            </>
          )}
        </div>
      )}
    </dialog>
  );
}
