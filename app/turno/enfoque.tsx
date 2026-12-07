'use client';

import {useCallback, useEffect, useState} from 'react';
import {IconoArea} from '@/componentes/area.tsx';
import {Aproximacion} from '@/componentes/cabina.tsx';
import {Cuenta} from '@/componentes/cuenta.tsx';
import {CaretLeftIcon, CaretRightIcon, ListChecksIcon} from '@/componentes/iconos.ts';
import {Manos, type DatosTarea} from './manos.tsx';

interface Luego {id: string; titulo: string; evento: string; hora: string; areaClave: string}

/** Una cosa a la vez. La persona está de pie y con una mano ocupada: arriba qué hacer, abajo con qué responder. */
export function Enfoque({tareas, luego, hechas, ahora}: {tareas: DatosTarea[]; luego: Luego[]; hechas: number; ahora: Date}) {
  const [elegida, setElegida] = useState<string | null>(null);
  const [todas, setTodas] = useState(false);
  const [logro, setLogro] = useState<{texto: string; bien: boolean} | null>(null);

  const pendientes = tareas.filter((t) => !t.bloqueo);
  const avisadas = tareas.filter((t) => t.bloqueo);
  // Si la elegida ya se cerró, sigue la primera pendiente: siempre la más urgente.
  const t = tareas.find((x) => x.id === elegida) ?? pendientes[0] ?? null;
  const i = t ? pendientes.indexOf(t) : -1;
  const ir = (paso: number) => setElegida(pendientes[(i + paso + pendientes.length) % pendientes.length].id);

  const alGuardar = useCallback((texto: string, bien: boolean) => { setLogro({texto, bien}); setElegida(null); }, []);
  useEffect(() => {
    if (!logro) return;
    const id = setTimeout(() => setLogro(null), 2200);
    return () => clearTimeout(id);
  }, [logro]);

  const hoja = 'relative mx-auto flex w-full max-w-lg flex-1 flex-col rounded-t-[32px] bg-papel px-5 pt-3.5 pb-[max(1rem,env(safe-area-inset-bottom))] text-tinta shadow-[0_-20px_60px_-20px_rgb(7_15_44/0.8)]';
  const fila = (x: {id: string; titulo: string; evento: string; areaClave: string}, detalle: string, tono: string, alTocar?: () => void) => {
    const cuerpo = <><IconoArea clave={x.areaClave} className="size-11" tamano={23} /><span className="min-w-0 flex-1"><span className="block leading-snug font-semibold">{x.titulo}</span><span className="block text-sm text-tinta-2">{x.evento}</span><span className={`block text-sm ${tono}`}>{detalle}</span></span>{alTocar && <CaretRightIcon size={16} weight="bold" className="text-[#9aa8c9]" aria-hidden />}</>;
    return <li key={x.id}>{alTocar ? <button type="button" className="flex w-full items-center gap-3.5 py-3.5 text-left" onClick={alTocar}>{cuerpo}</button> : <div className="flex items-center gap-3.5 py-3.5">{cuerpo}</div>}</li>;
  };
  const abrir = (id: string) => () => { setElegida(id); setTodas(false); };
  const listado = (
    <>
      {pendientes.length > 0 && <><h2 className="text-2xl tracking-[-0.03em]">Te {pendientes.length === 1 ? 'toca 1 cosa' : `tocan ${pendientes.length} cosas`}</h2><ul className="mt-1 divide-y divide-linea">{pendientes.map((x) => fila(x, x.cambio ?? (x.vencida ? 'Se pasó la hora' : `Hasta ${x.plazo}`), x.cambio || x.vencida ? 'font-medium text-naranja-tinta' : 'text-tinta-2', abrir(x.id)))}</ul></>}
      {avisadas.length > 0 && <><h2 className="mt-7 text-2xl tracking-[-0.03em] first:mt-0">Gerencia lo está viendo</h2><ul className="mt-1 divide-y divide-linea">{avisadas.map((x) => fila(x, x.bloqueo!, 'font-medium text-amarillo-tinta', abrir(x.id)))}</ul></>}
      {luego.length > 0 && <><h2 className="mt-7 text-2xl tracking-[-0.03em] first:mt-0">Más adelante</h2><ul className="mt-1 divide-y divide-linea">{luego.map((x) => fila(x, `Desde ${x.hora}`, 'text-tinta-2'))}</ul></>}
    </>
  );

  return (
    <main className="relative isolate flex flex-1 flex-col">
      <div className="mx-auto w-full max-w-lg px-5 pt-4">
        {/* Una luz por cosa: las de hoy ya hechas y las que faltan. */}
        {hechas + pendientes.length > 0 && (
          <div className="flex gap-1.5" role="img" aria-label={`${hechas} hechas, ${pendientes.length} por hacer`}>
            {Array.from({length: Math.min(hechas, 12)}, (_, k) => <span key={`h${k}`} className="foco foco-hecha !h-1.5 !w-auto flex-1" />)}
            {pendientes.map((x) => <span key={x.id} className={`foco !h-1.5 !w-auto flex-1 ${x === t ? 'foco-activa' : ''}`} />)}
          </div>
        )}
      </div>

      {logro ? (
        <div className="flex flex-1 flex-col items-center justify-center px-8 pb-20 text-center" role="status">
          <svg viewBox="0 0 120 120" className="brota size-36" aria-hidden><circle cx="60" cy="60" r="56" fill={logro.bien ? '#2fbf77' : '#fff'} /><path d={logro.bien ? 'M35 62l17 17 34-37' : 'M60 34v32M60 82v.5'} pathLength={1} className="tilde" fill="none" stroke={logro.bien ? '#fff' : '#1a4ae0'} strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" /></svg>
          <p className="entra mt-7 max-w-[18ch] text-[1.75rem] leading-tight font-semibold tracking-[-0.03em] text-balance">{logro.texto}</p>
        </div>
      ) : todas ? (
        <section className={`${hoja} entra mt-5`}>
          {listado}
          <div className="sticky bottom-4 mt-auto pt-6"><button className="boton boton-grande w-full" onClick={() => setTodas(false)}>{t ? 'Volver a mi tarea' : 'Volver'}</button></div>
        </section>
      ) : t ? (
        <>
          <section key={`q${t.id}`} className="entra mx-auto w-full max-w-lg px-5 pt-3 pb-5">
            <div className="flex min-h-11 items-center justify-between gap-2">
              <button type="button" className="-ml-1 flex min-h-11 items-center gap-2 rounded-full px-1 text-sm font-semibold" onClick={() => setTodas(true)}><ListChecksIcon size={20} weight="bold" aria-hidden />{i >= 0 ? `${i + 1} de ${pendientes.length}` : 'Ver todas'}</button>
              {pendientes.length > 1 && i >= 0 && (
                <span className="flex gap-2">
                  <button type="button" aria-label="Anterior" className="flex size-11 items-center justify-center rounded-full bg-white/12" onClick={() => ir(-1)}><CaretLeftIcon size={18} weight="bold" aria-hidden /></button>
                  <button type="button" aria-label="Siguiente" className="flex size-11 items-center justify-center rounded-full bg-white/12" onClick={() => ir(1)}><CaretRightIcon size={18} weight="bold" aria-hidden /></button>
                </span>
              )}
            </div>
            <div className="mt-2 flex items-start gap-4">
              <div className="min-w-0 flex-1">
                <h1 className="text-[1.9375rem] leading-[1.04] tracking-[-0.036em]">{t.titulo}</h1>
                <p className="mt-1.5 leading-snug text-white/90">{t.evento}, {t.empieza}</p>
              </div>
              <IconoArea clave={t.areaClave} className="size-14" tamano={30} />
            </div>
            <p className="mt-3">{t.vencida
              ? <span className="inline-flex min-h-9 items-center rounded-full bg-[#ffc83d] px-4 font-semibold text-[#3d2a00]">Se pasó la hora. ¿Algo te frena?</span>
              : <span className="inline-flex min-h-9 items-center gap-2 rounded-full bg-white/12 px-4">Te quedan <Cuenta hasta={t.venceEn} ahora={ahora} className="text-xl leading-none" /></span>}
            </p>
          </section>
          <section key={t.id} className={`${hoja} entra`}><Manos t={t} alGuardar={alGuardar} /></section>
        </>
      ) : (
        <>
          <div className="relative mx-auto flex w-full max-w-lg flex-col items-center overflow-hidden px-6 pt-12 pb-10 text-center">
            <Aproximacion className="-top-2 left-1/2 -z-10 w-[30rem] -translate-x-1/2 opacity-50" />
            <h1 className="text-[2.75rem] leading-none tracking-[-0.04em]">{avisadas.length ? 'Ya hiciste tu parte' : 'Todo al día'}</h1>
            <p className="mt-3 max-w-[30ch] text-white/90">{avisadas.length ? 'Gerencia está resolviendo lo que avisaste.' : luego.length ? 'Torre te avisa cuando toque lo siguiente.' : 'Cuando haya algo para tu área, aparecerá aquí.'}</p>
          </div>
          {(avisadas.length > 0 || luego.length > 0) && <section className={hoja}>{listado}</section>}
        </>
      )}
    </main>
  );
}
