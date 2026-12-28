'use client';

import Link from 'next/link';
import {useEffect, useState, type ReactNode} from 'react';
import {accionAsignar, accionMandar, accionRecordar, accionRetirar} from '@/app/acciones.ts';
import {Responder} from '@/app/panel/responder.tsx';
import {Resolver} from '@/app/torre/resolver.tsx';
import type {Alguien} from '@/nucleo/consultas.ts';
import {cuantoHay, loQueCambia} from '@/lib/textos.ts';
import {enNumero} from '@/nucleo/en-numero.ts';
import type {Asunto} from '@/nucleo/parte.ts';
import {CaretDownIcon, CaretRightIcon, XIcon} from '../iconos.ts';
import {Encargar, Revisar} from '../mando/encargar.tsx';
import {Orden, type AreaElegible} from '../orden.tsx';
import {Movimiento} from '../ser.tsx';
import {Aviso, Avatar, IconoNivel} from '../ui.tsx';
import {usarAccion} from '../usar-accion.ts';

const POR_PAGINA = 4;

/** Por qué se lo muestra: la regla que lo trajo hasta aquí, en palabras. */
const REGLA: Record<Asunto['tipo'], string> = {
  quien: 'Ya le pregunté a todos los que están en turno y nadie puede. A quien escojas le pregunto enseguida.',
  ayuda: 'Alguien pidió ayuda y su tarea está parada hasta que le contestes.',
  vencida: 'Ya pasó la hora y la tarea sigue abierta.',
  callada: 'Ya avisé y nadie contestó. Si nadie la toma, se atrasa.',
  foto: 'Esta tarea se da por buena cuando alguien mira la foto.',
  excepcion: 'Confirmar sin anticipo siempre lo decide una persona.',
  lugar: 'Lo que se aparta sin anticipo se libera al vencer el plazo.',
  fuente: 'Lo contó otra aplicación. Lo que toques aquí se hace allá, y queda anotado quién lo pidió.',
};

interface Comun {gente: Alguien[]; areas: AreaElegible[]; zona: string; ahora: Date; alLograr: (texto: string) => void}

export function Ficha({a, primera, dejar, gente, areas, zona, ahora, alLograr}: {a: Asunto; /** Lo más grave lleva el único botón naranja. */ primera: boolean; dejar: () => void} & Comun) {
  const [abierto, setAbierto] = useState<'gente' | 'orden' | 'responder' | null>(null);
  const [porque, setPorque] = useState(false);
  const [mas, setMas] = useState(false);
  const {ocupado, aviso, correr} = usarAccion(alLograr);
  const sinRespuesta = a.tipo === 'vencida' || a.tipo === 'callada';
  const abrir = (que: typeof abierto) => () => setAbierto(abierto === que ? null : que);
  /** Lo que casi nunca se usa va detrás de «Más», para que cada decisión sea una sola línea. Si hay una sola cosa, se ve de una vez. */
  const [deAlla, ...otrasDeAlla] = a.acciones;
  const mandar = (accion: string) => correr(() => accionMandar(a.origen!, accion));
  const otras: ReactNode[] = [
    ...otrasDeAlla.map((x) => <button key={x.clave} type="button" className="quieto" disabled={ocupado} onClick={() => mandar(x.clave)}>{x.texto}</button>),
    a.tipo === 'fuente' && deAlla && <button key="orden" type="button" className="quieto" aria-expanded={abierto === 'orden'} onClick={abrir('orden')}>Convertir en orden</button>,
    a.app?.url && <a key="abrir" href={a.app.url} target="_top" className="quieto">Abrir {a.app.nombre}</a>,
    a.operacionId && !a.suelta && a.tipo !== 'lugar' && <Link key="ver" href={`/panel/eventos/${a.operacionId}`} className="quieto">Ver expediente</Link>,
    ((sinRespuesta && a.propuesta) || a.tipo === 'ayuda' || a.tipo === 'quien') && <button key="otra" type="button" className="quieto" aria-expanded={abierto === 'gente'} onClick={abrir('gente')}>{a.propuesta ? 'Encargar a otra persona' : a.tipo === 'quien' ? 'Otra persona' : 'Encargar a alguien'}</button>,
    sinRespuesta && <button key="preguntar" type="button" className="quieto" disabled={ocupado} onClick={() => correr(() => accionRecordar(a.operacionId!, 'area', a.areaClave!))}>Preguntar cómo va</button>,
    a.suelta && a.tipo !== 'quien' && <button key="retirar" type="button" className="quieto" disabled={ocupado} onClick={() => correr(() => accionRetirar(a.operacionId!))}>Ya no hace falta</button>,
  ].filter(Boolean);
  const enFila = otras.length === 1 && !deAlla;
  /** Lo que cambia algo más que esto se dice antes de tocarlo. */
  const explica = loQueCambia([...(deAlla ? [deAlla] : []), ...(mas ? otrasDeAlla : [])]);
  const principal = `boton boton-chico ${primera ? 'boton-marca' : ''}`;
  return (
    <li className="px-4 py-4 sm:px-5">
      <div className="flex items-start gap-3">
        <IconoNivel nivel={a.nivel} className="size-7" tamano={15} />
        <div className="min-w-0 flex-1 pt-0.5">
          <h3 className="text-[0.9375rem] text-pretty">{a.titulo}</h3>
          <p className="mt-0.5 text-[0.8125rem] text-pretty text-tinta-2">{a.monto !== null && <><span className="font-medium text-tinta">{enNumero(a.monto, '$')}</span>. </>}{a.porque}</p>
        </div>
        <button type="button" onClick={dejar} title="Dejar para después" aria-label={`Dejar para después: ${a.titulo}`} className="boton boton-icono -mt-1.5 -mr-2.5"><XIcon size={15} aria-hidden /></button>
      </div>

      {a.tipo === 'excepcion' && <Resolver id={a.excepcionId!} />}
      {a.tipo === 'foto' && <Revisar id={a.tareaIds[0]} titulo={a.titulo} fotos={a.fotos} alLograr={alLograr} />}

      {/* Quién va se decide tocando a la persona: al lado está lo que contestó. */}
      {a.posibles.length > 0 && (
        <ul className="mt-3 divide-y divide-linea overflow-hidden rounded-lg border border-linea-2" aria-label="A quién mando">
          {a.posibles.map((p) => (
            <li key={p.id}>
              <button type="button" disabled={ocupado} onClick={() => correr(() => accionAsignar(a.tareaIds, p.id))} className="flex min-h-13 w-full items-center gap-3 px-3 py-2 text-left transition-colors duration-100 hover:bg-suave disabled:opacity-60">
                <Avatar nombre={p.nombre} className="size-8 text-xs" />
                <span className="min-w-0 flex-1"><span className="block leading-snug font-medium">{p.nombre}</span><span className="block text-[0.8125rem] text-tinta-2">{p.como}</span></span>
                <CaretRightIcon size={15} className="text-tinta-3" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-x-1.5 gap-y-1 max-[23.75rem]:gap-x-0.5 [&>.boton+.quieto]:ml-1 [&>.quieto:first-child]:-ml-1.5">
        {a.tipo === 'quien' && a.suelta && <button type="button" className="boton boton-2 boton-chico" disabled={ocupado} onClick={() => correr(() => accionRetirar(a.operacionId!))}>Hoy no se puede</button>}
        {a.tipo === 'ayuda' && <button type="button" className={principal} aria-expanded={abierto === 'responder'} onClick={abrir('responder')}>Responder</button>}
        {sinRespuesta && a.propuesta && <button type="button" className={`${principal} !pl-2`} disabled={ocupado} onClick={() => correr(() => accionAsignar(a.tareaIds, a.propuesta!.id))}><Avatar nombre={a.propuesta.nombre} className="size-5 !bg-white text-[0.5625rem]" />{ocupado ? 'Enviando…' : `Encargar a ${a.propuesta.nombre.split(' ')[0]}`}</button>}
        {sinRespuesta && !a.propuesta && <button type="button" className={principal} aria-expanded={abierto === 'gente'} onClick={abrir('gente')}>Encargar a alguien</button>}
        {deAlla && <button type="button" className={principal} disabled={ocupado} onClick={() => mandar(deAlla.clave)}>{ocupado ? 'Enviando…' : deAlla.texto}</button>}
        {a.tipo === 'fuente' && !deAlla && <button type="button" className={principal} aria-expanded={abierto === 'orden'} onClick={abrir('orden')}>Convertir en orden</button>}
        {a.tipo === 'lugar' && a.operacionId && <Link href={`/panel/eventos/${a.operacionId}`} className={principal}>Ver expediente</Link>}
        <button type="button" className="quieto" aria-expanded={porque} onClick={() => setPorque(!porque)}>¿Por qué?</button>
        {enFila ? otras : otras.length > 0 && <button type="button" className="quieto" aria-expanded={mas} onClick={() => setMas(!mas)}>Más<CaretDownIcon size={12} className={`transition-transform duration-150 ${mas ? 'rotate-180' : ''}`} aria-hidden /></button>}
      </div>
      {porque && <p className="entra mt-1.5 text-[0.8125rem] text-pretty text-tinta-2">{REGLA[a.tipo]}{a.propuesta && ` Propongo a ${a.propuesta.nombre.split(' ')[0]}: está ${a.propuesta.porque.charAt(0).toLowerCase()}${a.propuesta.porque.slice(1)}.`}</p>}
      {mas && !enFila && <div className="entra mt-1 -ml-1.5 flex flex-wrap gap-x-2.5">{otras}</div>}
      {explica.map((x) => <p key={x} className="mt-2 text-[0.8125rem] text-pretty text-tinta-2">{x}</p>)}
      {abierto === 'gente' && <div className="entra"><Encargar ids={a.tareaIds} area={a.areaClave!} gente={gente} alLograr={alLograr} /></div>}
      {abierto === 'responder' && <div className="entra"><Responder id={a.tareaIds[0]} faltante={a.faltante} atendida={a.atendida} alLograr={alLograr} /></div>}
      {abierto === 'orden' && (
        <div className="entra mt-4 border-t border-linea pt-4">
          <Orden id={`o-${a.clave}`} areas={areas} gente={gente} zona={zona} ahora={ahora} alLograr={alLograr} alCerrar={() => setAbierto(null)}
            inicial={{titulo: a.titulo.slice(0, 120), areaId: areas.find((x) => x.clave === a.areaClave)?.id, usuarioId: a.propuesta?.id, origen: a.origen}} />
        </div>
      )}
      <Aviso aviso={aviso} />
    </li>
  );
}

const DEJADO = 'torre:despues';
const VUELVE_MS = 2 * 3_600_000;

/** Lo que espera una decisión. Lo que alguien dejó para después sale de su vista dos horas, solo en su equipo; si sigue sin resolverse, vuelve. */
export function usarPendientes(asuntos: Asunto[]) {
  const [dejado, setDejado] = useState<Record<string, number>>({});
  useEffect(() => {
    try { setDejado(Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem(DEJADO) ?? '{}') as Record<string, number>).filter(([, hasta]) => hasta > Date.now()))); } catch { /* sin memoria: se ve todo */ }
  }, []);
  const guardar = (d: Record<string, number>) => { setDejado(d); try { localStorage.setItem(DEJADO, JSON.stringify(d)); } catch { /* no se recuerda, pero funciona */ } };
  const lista = asuntos.filter((a) => !(a.clave in dejado));
  return {lista, dejados: asuntos.length - lista.length, dejar: (clave: string) => guardar({...dejado, [clave]: Date.now() + VUELVE_MS}), traer: () => guardar({})};
}

/** Está guardado hasta que alguien lo quiera ver: la pantalla dice cuánto hay y si algo no puede esperar. */
export function Guardado({lista, abierto, alTocar, className = ''}: {lista: Asunto[]; abierto: boolean; alTocar: () => void; className?: string}) {
  const urgentes = lista.filter((a) => a.nivel === 'naranja' || a.nivel === 'rojo').length;
  return <button type="button" className={`guardado ${className}`} aria-expanded={abierto} onClick={alTocar}>{cuantoHay(lista.length, urgentes)}<CaretDownIcon size={14} aria-hidden /></button>;
}

/** Lo que no avanza hasta que alguien decida, con la decisión a un toque. Sale debajo de Torre cuando se pide. */
export function Asuntos({pendientes: {lista, dejados, dejar, traer}, fijado, ...comun}: {pendientes: ReturnType<typeof usarPendientes>; /** De dónde sale todo lo que dice. */ fijado: [string, string][]} & Comun) {
  const [hasta, setHasta] = useState(POR_PAGINA);
  const deDonde = (
    <>
      <dl className="grid gap-1 pb-2 text-[0.8125rem]">{fijado.map(([que, cuanto]) => <div key={que} className="flex justify-between gap-4"><dt className="text-tinta-2">{que}</dt><dd className="text-right font-medium">{cuanto}</dd></div>)}</dl>
      <p className="text-[0.8125rem] text-pretty text-tinta-2">Comparo la hora de cada tarea con quién respondió. Si no tengo el dato, no lo digo.</p>
      <Movimiento className="my-1.5 -ml-1.5" />
    </>
  );
  return (
    <section aria-label="Para decidir" className="entra order-2 border border-linea bg-papel max-lg:-mx-4 sm:max-lg:-mx-6 max-lg:border-x-0 max-lg:border-t-0 lg:mt-6 lg:rounded-2xl xl:mt-0 xl:mb-4">
      {lista.length ? <ul className="divide-y divide-linea">{lista.slice(0, hasta).map((a, i) => <Ficha key={a.clave} a={a} primera={!i} dejar={() => dejar(a.clave)} {...comun} />)}</ul>
        : <div className="px-4 pt-4 sm:px-5">{deDonde}</div>}
      {(lista.length > hasta || dejados > 0) && (
        <div className="grid gap-2 border-t border-linea px-4 py-3 sm:px-5">
          {lista.length > hasta && <button type="button" className="boton boton-2 boton-chico" onClick={() => setHasta(hasta + POR_PAGINA)}>Ver {Math.min(POR_PAGINA, lista.length - hasta)} más</button>}
          {dejados > 0 && <button type="button" className="quieto justify-self-start" onClick={traer}>Mostrar lo que dejé ({dejados})</button>}
        </div>
      )}
      {lista.length > 0 && (
        <details className="group border-t border-linea px-4 sm:px-5">
          <summary className="flex min-h-11 items-center gap-1.5 text-[0.875rem] font-medium text-tinta-2 hover:text-tinta">En qué me fijé <CaretDownIcon size={13} className="transition-transform duration-150 group-open:rotate-180" aria-hidden /></summary>
          {deDonde}
        </details>
      )}
    </section>
  );
}
