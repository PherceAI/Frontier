'use client';

import {useCallback, useEffect, useRef, useState} from 'react';
import {IconoArea} from '@/componentes/area.tsx';
import {Cuenta} from '@/componentes/cuenta.tsx';
import {usarHabla} from '@/componentes/habla.ts';
import {CaretLeftIcon, CaretRightIcon, ListChecksIcon} from '@/componentes/iconos.ts';
import type {AreaElegible} from '@/componentes/orden.tsx';
import {Dicho, Ser, type EstadoSer} from '@/componentes/ser.tsx';
import {guiaLibre, guiaLogro, guiaTarea, type Situacion} from '@/lib/guia.ts';
import {Companero, Otras, type EnOtra, type Pedido} from './companero.tsx';
import {Manos, type DatosTarea} from './manos.tsx';

interface Luego {id: string; titulo: string; evento: string; hora: string; areaClave: string}
interface Logro {texto: string; bien: boolean; sigue?: string}
const LOGRO_MS = 3000;

/** Una cosa a la vez, con Torre al lado. La persona está de pie y con una mano ocupada: arriba qué hacer, abajo con qué responder. */
export function Enfoque({cabecera, situacion, tareas, luego, otras, pedidos, areas, zona, ahora}: {
  cabecera: React.ReactNode; situacion: Situacion; tareas: DatosTarea[]; luego: Luego[]; otras: EnOtra[]; pedidos: Pedido[]; areas: AreaElegible[]; zona: string; ahora: Date;
}) {
  const {hechas, sinArea, enTurno, nombre} = situacion;
  const [elegida, setElegida] = useState<string | null>(null);
  const [todas, setTodas] = useState(false);
  const [logro, setLogro] = useState<Logro | null>(null);
  const [vaDiciendo, setVaDiciendo] = useState<string | null>(null);
  const [conTorre, setConTorre] = useState(false);
  const habla = usarHabla();
  const {decir} = habla;

  const pendientes = tareas.filter((t) => !t.bloqueo && !t.deOtro);
  const deOtros = tareas.filter((t) => !t.bloqueo && t.deOtro);
  const avisadas = tareas.filter((t) => t.bloqueo);
  // Si la elegida ya se cerró, sigue la primera pendiente: siempre la más urgente.
  const t = tareas.find((x) => x.id === elegida) ?? pendientes[0] ?? null;
  // La tarea en pantalla no cambia sola: si llega otra más urgente, no se pierde lo que se estaba contando.
  if (!logro && t && elegida !== t.id) { setElegida(t.id); setVaDiciendo(null); }
  const i = t ? pendientes.indexOf(t) : -1;
  const ir = (paso: number) => { setVaDiciendo(null); setElegida(pendientes[(i + paso + pendientes.length) % pendientes.length].id); };

  const siguiente = pendientes.find((x) => x !== t)?.titulo ?? null;
  const contexto = useRef({hechas, siguiente});
  contexto.current = {hechas, siguiente};
  const alGuardar = useCallback((texto: string, bien: boolean) => {
    const c = contexto.current;
    setLogro({texto: bien ? `¡Listo, ${nombre}!` : texto, bien, sigue: bien ? guiaLogro(c.hechas + 1, c.siguiente) : undefined});
    setElegida(null);
    setVaDiciendo(null);
  }, [nombre]);
  useEffect(() => {
    if (!logro) return;
    decir(`${logro.texto} ${logro.sigue ?? ''}`);
    const id = setTimeout(() => setLogro(null), LOGRO_MS);
    return () => clearTimeout(id);
  }, [logro]);

  // Al marcar el turno, Torre lo recibe o lo despide.
  const antes = useRef(enTurno);
  useEffect(() => {
    if (antes.current === enTurno) return;
    antes.current = enTurno;
    setLogro(enTurno ? {texto: `Empezamos, ${nombre}`, bien: true, sigue: pendientes.length ? `Te ${pendientes.length === 1 ? 'toca 1 cosa' : `tocan ${pendientes.length} cosas`}. Vamos una por una.` : 'Por ahora no hay nada. Yo te aviso.'}
      : {texto: `Hasta pronto, ${nombre}`, bien: true, sigue: hechas ? `Hoy hiciste ${hechas} ${hechas === 1 ? 'tarea' : 'tareas'}. Buen trabajo.` : 'Descansa.'});
  }, [enTurno]);

  const enOtra = otras.find((o) => o.faltan)?.nombre ?? null;
  const dice = vaDiciendo ?? (t ? guiaTarea(t, situacion, ahora) : guiaLibre(situacion, {avisadas: avisadas.length, sigue: luego[0] ?? null, enOtra}));
  // Solo lo dice en voz alta al cambiar de asunto, no con cada tecla.
  const loDicho = t ? `${t.id}:${t.esMia}:${t.pregunta}` : 'libre';
  useEffect(() => { if (!logro) decir(t ? `${t.titulo}. ${dice}` : dice); }, [loDicho, Boolean(logro)]);
  const estado: EstadoSer = logro ? (logro.bien ? 'celebra' : 'hablando') : !enTurno && !t ? 'duerme' : habla.hablando ? 'hablando' : t && (t.vencida || t.cambio || t.devuelta) ? 'atento' : 'calma';

  const hoja = 'mx-auto flex w-full max-w-lg flex-1 flex-col gap-3 px-4 pt-5 pb-[max(1rem,env(safe-area-inset-bottom))] sm:flex-none';
  const fila = (x: {id: string; titulo: string; evento: string; areaClave: string}, detalle: string, tono: string, alTocar?: () => void) => {
    const cuerpo = <><IconoArea clave={x.areaClave} className="size-10" tamano={20} /><span className="min-w-0 flex-1"><span className="block leading-snug font-medium">{x.titulo}</span><span className="block text-[0.8125rem] text-tinta-2">{x.evento}</span><span className={`block text-[0.8125rem] ${tono}`}>{detalle}</span></span>{alTocar && <CaretRightIcon size={15} className="text-tinta-3" aria-hidden />}</>;
    return <li key={x.id}>{alTocar ? <button type="button" className="flex w-full items-center gap-3.5 py-3.5 text-left" onClick={alTocar}>{cuerpo}</button> : <div className="flex items-center gap-3.5 py-3.5">{cuerpo}</div>}</li>;
  };
  const abrir = (id: string) => () => { setElegida(id); setVaDiciendo(null); setTodas(false); };
  const hayListado = pendientes.length + avisadas.length + deOtros.length + luego.length > 0;
  const listado = hayListado && (
    <div className="hoja p-5">
      {pendientes.length > 0 && <><h2 className="text-base">Te {pendientes.length === 1 ? 'toca 1 tarea' : `tocan ${pendientes.length} tareas`}</h2><ul className="mt-1 divide-y divide-linea">{pendientes.map((x) => fila(x, x.cambio ?? (x.devuelta ? x.nota ?? 'Falta un detalle' : x.vencida ? 'Se pasó la hora' : `${x.esMia ? 'Es tuya, hasta' : x.encargo ? `Te la encargó ${x.encargo}, hasta` : 'Nadie la tiene, hasta'} ${x.plazo}`), x.cambio || x.vencida || x.devuelta ? 'font-medium text-naranja-tinta' : 'text-tinta-2', abrir(x.id)))}</ul></>}
      {avisadas.length > 0 && <><h2 className="mt-6 text-base first:mt-0">Pediste ayuda</h2><ul className="mt-1 divide-y divide-linea">{avisadas.map((x) => fila(x, `${x.bloqueo}. ${x.ayuda ?? ''}`, 'font-medium text-amarillo-tinta', abrir(x.id)))}</ul></>}
      {deOtros.length > 0 && <><h2 className="mt-6 text-base first:mt-0">Las lleva el equipo</h2><ul className="mt-1 divide-y divide-linea">{deOtros.map((x) => fila(x, `${x.tomadaPor}, hasta ${x.plazo}`, 'text-tinta-2', abrir(x.id)))}</ul></>}
      {luego.length > 0 && <><h2 className="mt-6 text-base first:mt-0">Más adelante</h2><ul className="mt-1 divide-y divide-linea">{luego.map((x) => fila(x, `Desde ${x.hora}`, 'text-tinta-2'))}</ul></>}
    </div>
  );

  return (
    <main className="flex flex-1 flex-col">
      {/* Arriba, en lo oscuro, Torre y qué hacer. Abajo, en lo claro, con qué responder. */}
      <div className={`hondo rounded-b-3xl px-4 pt-[max(0.875rem,env(safe-area-inset-top))] pb-5 ${logro ? 'flex flex-1 flex-col' : ''}`}>
        <div className={`mx-auto w-full max-w-lg ${logro ? 'flex flex-1 flex-col' : ''}`}>
          {cabecera}
          {hechas + pendientes.length > 0 && (
            <div className="mt-4 flex gap-1" role="img" aria-label={`${hechas} hechas, ${pendientes.length} por hacer`}>
              {Array.from({length: Math.min(hechas, 12)}, (_, k) => <span key={`h${k}`} className="h-1.5 flex-1 rounded-full bg-marca" />)}
              {pendientes.map((x) => <span key={x.id} className={`h-1.5 flex-1 rounded-full ${x === t ? 'bg-white' : 'bg-white/25'}`} />)}
            </div>
          )}
          {logro ? (
            <div className="flex flex-1 flex-col items-center justify-center pb-16 text-center" role="status">
              <Ser estado={estado} className="size-44" />
              <p className="mt-4 text-[1.625rem] leading-tight font-medium tracking-[-0.03em] text-balance">{logro.texto}</p>
              {logro.sigue && <p className="mt-2 max-w-[30ch] text-base text-balance text-tinta-2"><Dicho texto={logro.sigue} /></p>}
            </div>
          ) : !todas && (t ? (
            <section key={`q${t.id}`} className="entra">
              <div className="mt-3 flex items-center gap-2">
                <button type="button" className="-ml-1.5 shrink-0 rounded-full" aria-label="Hablar con Torre" onClick={() => setConTorre(true)}><Ser estado={estado} aros={false} className="size-[4.75rem]" /></button>
                <p className="min-w-0 flex-1 text-[0.9375rem] leading-snug text-pretty" aria-live="polite"><Dicho texto={dice} /></p>
              </div>
              <div className="mt-1 flex items-start justify-between gap-2">
                <h1 className="min-w-0 pt-1 text-[1.5rem] leading-tight font-medium tracking-[-0.03em]">{t.titulo}</h1>
                {pendientes.length > 1 && i >= 0 && (
                  <span className="-mr-2 flex shrink-0">
                    <button type="button" aria-label="Anterior" className="boton boton-icono" onClick={() => ir(-1)}><CaretLeftIcon size={18} aria-hidden /></button>
                    <button type="button" aria-label="Siguiente" className="boton boton-icono" onClick={() => ir(1)}><CaretRightIcon size={18} aria-hidden /></button>
                  </span>
                )}
              </div>
              <p className="mt-0.5 leading-snug text-tinta-2">{[t.evento, t.empieza].filter(Boolean).join(', ')}</p>
              <div className="mt-1.5 -mb-2 flex min-h-11 items-center justify-between gap-3">
                {t.bloqueo ? <span /> : t.vencida ? <span className="pastilla h-8 bg-naranja-suave text-sm text-naranja-tinta">Se pasó la hora</span> : <span className="text-tinta-2">Te quedan <Cuenta hasta={t.venceEn} ahora={ahora} className="ml-1 text-xl text-tinta" /></span>}
                <button type="button" className="-mr-1 flex min-h-11 items-center gap-1.5 px-1 text-[0.8125rem] font-medium text-tinta-2" onClick={() => setTodas(true)}><ListChecksIcon size={18} aria-hidden />{i >= 0 ? `${i + 1} de ${pendientes.length}` : 'Ver todas'}</button>
              </div>
            </section>
          ) : (
            <div className="flex flex-col items-center pt-6 pb-4 text-center">
              <button type="button" className="rounded-full" aria-label="Hablar con Torre" onClick={() => setConTorre(true)}><Ser estado={estado} className="size-36" /></button>
              <h1 className="mt-3 text-[1.625rem] font-medium tracking-[-0.03em]">{sinArea ? 'Aún no tienes un área' : avisadas.length ? 'Ya hiciste tu parte' : 'Todo al día'}</h1>
              <p className="mt-1.5 max-w-[34ch] text-pretty text-tinta-2" aria-live="polite"><Dicho texto={dice} /></p>
            </div>
          ))}
        </div>
      </div>

      {logro ? null : todas ? (
        <section className={`${hoja} entra`}>
          {listado}
          <Otras otras={otras} />
          <div className="sticky bottom-4 mt-auto pt-6"><button className="boton boton-grande w-full" onClick={() => setTodas(false)}>{t ? 'Volver a mi tarea' : 'Volver'}</button></div>
        </section>
      ) : t ? <section key={t.id} className={`${hoja} entra`}><Manos key={`${t.id}:${t.esMia}`} t={t} juntas={t.esMia || t.deOtro ? [] : pendientes.filter((x) => x.grupo === t.grupo && !x.esMia).map((x) => x.id)} alGuardar={alGuardar} alAvanzar={setVaDiciendo} /></section>
        : (
          <section className={hoja}>
            <Otras otras={otras} />
            {listado}
            {!sinArea && <button type="button" className="boton boton-2 boton-grande" onClick={() => setConTorre(true)}>Pedir algo a otra área</button>}
          </section>
        )}
      <Companero abierto={conTorre} alCerrar={() => setConTorre(false)} estado={estado === 'duerme' ? 'calma' : estado} nombre={nombre} voz={habla} areas={areas} pedidos={pedidos} cuantas={tareas.length + luego.length} zona={zona} ahora={ahora}
        alVerTodas={() => { setConTorre(false); setTodas(true); }} alLograr={(texto) => { setConTorre(false); setLogro({texto: 'Pedido enviado', bien: true, sigue: texto.replace(/^Enviado\. /, '')}); }} />
    </main>
  );
}
