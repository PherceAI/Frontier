'use client';

import {useCallback, useEffect, useState} from 'react';
import {IconoArea} from '@/componentes/area.tsx';
import {Cuenta} from '@/componentes/cuenta.tsx';
import {CaretLeftIcon, CaretRightIcon, CheckIcon, ListChecksIcon, PaperPlaneTiltIcon} from '@/componentes/iconos.ts';
import {Manos, type DatosTarea} from './manos.tsx';

interface Luego {id: string; titulo: string; evento: string; hora: string; areaClave: string}

/** Una cosa a la vez. La persona está de pie y con una mano ocupada: arriba qué hacer, abajo con qué responder. */
export function Enfoque({cabecera, sinArea, tareas, luego, hechas, ahora}: {cabecera: React.ReactNode; sinArea: boolean; tareas: DatosTarea[]; luego: Luego[]; hechas: number; ahora: Date}) {
  const [elegida, setElegida] = useState<string | null>(null);
  const [todas, setTodas] = useState(false);
  const [logro, setLogro] = useState<{texto: string; bien: boolean} | null>(null);

  const pendientes = tareas.filter((t) => !t.bloqueo && !t.deOtro);
  const deOtros = tareas.filter((t) => !t.bloqueo && t.deOtro);
  const avisadas = tareas.filter((t) => t.bloqueo);
  // Si la elegida ya se cerró, sigue la primera pendiente: siempre la más urgente.
  const t = tareas.find((x) => x.id === elegida) ?? pendientes[0] ?? null;
  // La tarea en pantalla no cambia sola: si llega otra más urgente, no se pierde lo que se estaba contando.
  if (!logro && t && elegida !== t.id) setElegida(t.id);
  const i = t ? pendientes.indexOf(t) : -1;
  const ir = (paso: number) => setElegida(pendientes[(i + paso + pendientes.length) % pendientes.length].id);

  const alGuardar = useCallback((texto: string, bien: boolean) => { setLogro({texto, bien}); setElegida(null); }, []);
  useEffect(() => {
    if (!logro) return;
    const id = setTimeout(() => setLogro(null), 2200);
    return () => clearTimeout(id);
  }, [logro]);

  const hoja = 'mx-auto flex w-full max-w-lg flex-1 flex-col px-4 pt-5 pb-[max(1rem,env(safe-area-inset-bottom))] sm:flex-none';
  const fila = (x: {id: string; titulo: string; evento: string; areaClave: string}, detalle: string, tono: string, alTocar?: () => void) => {
    const cuerpo = <><IconoArea clave={x.areaClave} className="size-10" tamano={20} /><span className="min-w-0 flex-1"><span className="block leading-snug font-medium">{x.titulo}</span><span className="block text-[0.8125rem] text-tinta-2">{x.evento}</span><span className={`block text-[0.8125rem] ${tono}`}>{detalle}</span></span>{alTocar && <CaretRightIcon size={15} className="text-tinta-3" aria-hidden />}</>;
    return <li key={x.id}>{alTocar ? <button type="button" className="flex w-full items-center gap-3.5 py-3.5 text-left" onClick={alTocar}>{cuerpo}</button> : <div className="flex items-center gap-3.5 py-3.5">{cuerpo}</div>}</li>;
  };
  const abrir = (id: string) => () => { setElegida(id); setTodas(false); };
  const listado = (
    <>
      {pendientes.length > 0 && <><h2 className="text-base">Te {pendientes.length === 1 ? 'toca 1 tarea' : `tocan ${pendientes.length} tareas`}</h2><ul className="mt-1 divide-y divide-linea">{pendientes.map((x) => fila(x, x.cambio ?? (x.devuelta ? x.nota ?? 'Falta un detalle' : x.vencida ? 'Se pasó la hora' : `${x.esMia ? 'Es tuya, hasta' : x.encargo ? `Te la encargó ${x.encargo}, hasta` : 'Nadie la tiene, hasta'} ${x.plazo}`), x.cambio || x.vencida || x.devuelta ? 'font-medium text-naranja-tinta' : 'text-tinta-2', abrir(x.id)))}</ul></>}
      {avisadas.length > 0 && <><h2 className="mt-6 text-base first:mt-0">Pediste ayuda</h2><ul className="mt-1 divide-y divide-linea">{avisadas.map((x) => fila(x, `${x.bloqueo}. ${x.ayuda ?? ''}`, 'font-medium text-amarillo-tinta', abrir(x.id)))}</ul></>}
      {deOtros.length > 0 && <><h2 className="mt-6 text-base first:mt-0">Las lleva el equipo</h2><ul className="mt-1 divide-y divide-linea">{deOtros.map((x) => fila(x, `${x.tomadaPor}, hasta ${x.plazo}`, 'text-tinta-2', abrir(x.id)))}</ul></>}
      {luego.length > 0 && <><h2 className="mt-6 text-base first:mt-0">Más adelante</h2><ul className="mt-1 divide-y divide-linea">{luego.map((x) => fila(x, `Desde ${x.hora}`, 'text-tinta-2'))}</ul></>}
    </>
  );

  return (
    <main className="flex flex-1 flex-col">
      {/* Arriba, en lo oscuro, qué hacer. Abajo, en lo claro, con qué responder. */}
      <div className="hondo rounded-b-3xl px-4 pt-[max(0.875rem,env(safe-area-inset-top))] pb-5">
        <div className="mx-auto w-full max-w-lg">
          {cabecera}
          {hechas + pendientes.length > 0 && (
            <div className="mt-4 flex gap-1" role="img" aria-label={`${hechas} hechas, ${pendientes.length} por hacer`}>
              {Array.from({length: Math.min(hechas, 12)}, (_, k) => <span key={`h${k}`} className="h-1.5 flex-1 rounded-full bg-marca" />)}
              {pendientes.map((x) => <span key={x.id} className={`h-1.5 flex-1 rounded-full ${x === t ? 'bg-white' : 'bg-white/25'}`} />)}
            </div>
          )}
          {!logro && !todas && (t ? (
            <section key={`q${t.id}`} className="entra pt-2">
              <div className="flex min-h-11 items-center justify-between gap-2">
                <button type="button" className="flex min-h-11 items-center gap-2 text-[0.8125rem] font-medium text-tinta-2" onClick={() => setTodas(true)}><ListChecksIcon size={18} aria-hidden />{i >= 0 ? `${i + 1} de ${pendientes.length}` : 'Ver todas'}</button>
                {pendientes.length > 1 && i >= 0 && (
                  <span className="flex">
                    <button type="button" aria-label="Anterior" className="boton boton-icono" onClick={() => ir(-1)}><CaretLeftIcon size={18} aria-hidden /></button>
                    <button type="button" aria-label="Siguiente" className="boton boton-icono" onClick={() => ir(1)}><CaretRightIcon size={18} aria-hidden /></button>
                  </span>
                )}
              </div>
              <div className="mt-1 flex items-start gap-4">
                <div className="min-w-0 flex-1">
                  <h1 className="text-[1.625rem] leading-tight font-medium tracking-[-0.03em]">{t.titulo}</h1>
                  <p className="mt-1.5 leading-snug text-tinta-2">{t.evento}, {t.empieza}</p>
                </div>
                <IconoArea clave={t.areaClave} className="size-12 !rounded-2xl" tamano={25} />
              </div>
              {!t.bloqueo && <p className="mt-4">{t.vencida
                ? <span className="pastilla h-8 bg-naranja-suave text-sm text-naranja-tinta">Se pasó la hora</span>
                : <span className="text-tinta-2">Te quedan <Cuenta hasta={t.venceEn} ahora={ahora} className="ml-1 text-xl text-tinta" /></span>}
              </p>}
            </section>
          ) : (
            <div className="pt-10 pb-6 text-center">
              <h1 className="text-[1.625rem] font-medium tracking-[-0.03em]">{avisadas.length ? 'Ya hiciste tu parte' : sinArea ? 'Aún no tienes un área' : 'Todo al día'}</h1>
              <p className="mx-auto mt-1.5 max-w-[34ch] text-tinta-2">{avisadas.length ? 'Gerencia está resolviendo lo que avisaste.' : sinArea ? 'Pídele a Gerencia que elija cuál cubres. Desde ahí te llegarán sus tareas.' : luego.length ? 'Torre te avisa cuando toque lo siguiente.' : 'Cuando haya algo para tu área, aparecerá aquí.'}</p>
            </div>
          ))}
        </div>
      </div>

      {logro ? (
        <div className="flex flex-1 flex-col items-center justify-center px-8 pb-20 text-center" role="status">
          <span className={`flex size-16 items-center justify-center rounded-full ${logro.bien ? 'bg-marca-suave text-marca' : 'bg-amarillo-suave text-amarillo-tinta'}`} aria-hidden>{logro.bien ? <CheckIcon size={30} weight="bold" /> : <PaperPlaneTiltIcon size={28} />}</span>
          <p className="mt-4 max-w-[26ch] text-lg font-medium text-balance">{logro.texto}</p>
        </div>
      ) : todas ? (
        <section className={`${hoja} entra`}>
          <div className="hoja p-5">{listado}</div>
          <div className="sticky bottom-4 mt-auto pt-6"><button className="boton boton-grande w-full" onClick={() => setTodas(false)}>{t ? 'Volver a mi tarea' : 'Volver'}</button></div>
        </section>
      ) : t ? <section key={t.id} className={`${hoja} entra`}><Manos key={`${t.id}:${t.esMia}`} t={t} juntas={t.esMia || t.deOtro ? [] : pendientes.filter((x) => x.grupo === t.grupo && !x.esMia).map((x) => x.id)} alGuardar={alGuardar} /></section>
        : (avisadas.length > 0 || luego.length > 0 || deOtros.length > 0) && <section className={hoja}><div className="hoja p-5">{listado}</div></section>}
    </main>
  );
}
