'use client';

import Link from 'next/link';
import {useState} from 'react';
import {accionAsignar, accionRecordar, accionRetirar} from '@/app/acciones.ts';
import {Responder} from '@/app/panel/responder.tsx';
import {Resolver} from '@/app/torre/resolver.tsx';
import type {Alguien} from '@/nucleo/consultas.ts';
import type {Asunto} from '@/nucleo/parte.ts';
import {CaretRightIcon} from '../iconos.ts';
import {Encargar, Revisar} from '../mando/encargar.tsx';
import {Orden, type AreaElegible} from '../orden.tsx';
import {Aviso, Avatar, IconoNivel} from '../ui.tsx';
import {usarAccion} from '../usar-accion.ts';

const POR_PAGINA = 4;
const QUIETO = 'inline-flex min-h-8 items-center gap-1 rounded-full px-2.5 text-[0.8125rem] font-medium text-marca transition-colors duration-100 hover:bg-marca-suave disabled:opacity-60 [@media(pointer:coarse)]:min-h-11';

interface Comun {gente: Alguien[]; areas: AreaElegible[]; zona: string; ahora: Date; alLograr: (texto: string) => void}

function Ficha({a, gente, areas, zona, ahora, alLograr}: {a: Asunto} & Comun) {
  const [abierto, setAbierto] = useState<'gente' | 'orden' | 'responder' | null>(null);
  const {ocupado, aviso, correr} = usarAccion(alLograr);
  const sinRespuesta = a.tipo === 'vencida' || a.tipo === 'callada';
  const abrir = (que: typeof abierto) => () => setAbierto(abierto === que ? null : que);
  return (
    <li className="flex gap-3 p-4">
      <IconoNivel nivel={a.nivel} />
      <div className="min-w-0 flex-1">
        <h3 className="text-[0.9375rem] leading-snug text-pretty">{a.titulo}</h3>
        <p className="mt-0.5 text-[0.8125rem] text-pretty text-tinta-2">{a.porque}</p>

        {a.tipo === 'excepcion' && <Resolver id={a.excepcionId!} />}
        {a.tipo === 'foto' && <Revisar id={a.tareaIds[0]} titulo={a.titulo} fotos={a.fotos} alLograr={alLograr} />}

        {(sinRespuesta || a.tipo === 'fuente' || a.tipo === 'ayuda') && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            {a.tipo === 'ayuda' && <button type="button" className="boton boton-chico" aria-expanded={abierto === 'responder'} onClick={abrir('responder')}>Responder</button>}
            {sinRespuesta && a.propuesta && <button type="button" className="boton boton-chico !pl-1.5" disabled={ocupado} title={a.propuesta.porque} onClick={() => correr(() => accionAsignar(a.tareaIds, a.propuesta!.id))}><Avatar nombre={a.propuesta.nombre} className="size-5 text-[0.5625rem]" />{ocupado ? 'Enviando…' : `Encargar a ${a.propuesta.nombre.split(' ')[0]}`}</button>}
            {a.tipo === 'fuente' && <button type="button" className="boton boton-chico" aria-expanded={abierto === 'orden'} onClick={abrir('orden')}>Convertir en orden</button>}
            {(sinRespuesta || a.tipo === 'ayuda') && <button type="button" className={QUIETO} aria-expanded={abierto === 'gente'} onClick={abrir('gente')}>{a.propuesta ? 'A otra persona' : 'Encargar a alguien'}</button>}
            {sinRespuesta && <button type="button" className={QUIETO} disabled={ocupado} onClick={() => correr(() => accionRecordar(a.operacionId!, 'area', a.areaClave!))}>Preguntar</button>}
            {a.suelta && <button type="button" className={`${QUIETO} !text-tinta-2`} disabled={ocupado} onClick={() => correr(() => accionRetirar(a.operacionId!))}>Ya no hace falta</button>}
          </div>
        )}
        {sinRespuesta && a.propuesta && !abierto && <p className="mt-1.5 text-[0.8125rem] text-tinta-3">{a.propuesta.porque}.</p>}
        {abierto === 'gente' && <div className="entra"><Encargar ids={a.tareaIds} area={a.areaClave!} gente={gente} alLograr={alLograr} /></div>}
        {abierto === 'responder' && <div className="entra"><Responder id={a.tareaIds[0]} faltante={a.faltante} atendida={a.atendida} alLograr={alLograr} /></div>}
        {abierto === 'orden' && (
          <div className="entra mt-4 border-t border-linea pt-4">
            <Orden id={`o-${a.clave}`} areas={areas} gente={gente} zona={zona} ahora={ahora} alLograr={alLograr} alCerrar={() => setAbierto(null)}
              inicial={{titulo: a.titulo.slice(0, 120), areaId: areas.find((x) => x.clave === a.areaClave)?.id, usuarioId: a.propuesta?.id, origen: a.origen}} />
          </div>
        )}
        {a.operacionId && !a.suelta && <Link href={`/panel/eventos/${a.operacionId}`} className={`${QUIETO} mt-1.5 -ml-2.5`}>Ver expediente <CaretRightIcon size={12} weight="bold" aria-hidden /></Link>}
        <Aviso aviso={aviso} />
      </div>
    </li>
  );
}

/** Lo que no avanza hasta que alguien decida, con la decisión a un toque. */
export function Asuntos({asuntos, ...comun}: {asuntos: Asunto[]} & Comun) {
  const [hasta, setHasta] = useState(POR_PAGINA);
  return (
    <section aria-label="Te necesitan">
      <h2 className="mb-3 flex items-baseline gap-2 text-base">Te necesitan <span className="text-sm font-normal text-tinta-2">{asuntos.length || ''}</span></h2>
      {asuntos.length ? (
        <>
          <ul className="hoja divide-y divide-linea">{asuntos.slice(0, hasta).map((a) => <Ficha key={a.clave} a={a} {...comun} />)}</ul>
          {asuntos.length > hasta && <button type="button" className="boton boton-2 mt-3 w-full" onClick={() => setHasta(hasta + POR_PAGINA)}>Ver {Math.min(POR_PAGINA, asuntos.length - hasta)} más</button>}
        </>
      ) : <p className="hoja p-5 text-tinta-2">Nada espera por ti. Lo que pase, Torre te lo dice aquí.</p>}
    </section>
  );
}
