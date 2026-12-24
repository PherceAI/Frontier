'use client';

import Link from 'next/link';
import {useCallback, useEffect, useRef, useState} from 'react';
import {accionPreguntar} from '@/app/acciones.ts';
import type {Alguien} from '@/nucleo/consultas.ts';
import type {Contesta} from '@/nucleo/conversar.ts';
import type {Animo} from '@/nucleo/parte.ts';
import {IconoArea} from '../area.tsx';
import {usarHabla} from '../habla.ts';
import {CaretRightIcon, PaperPlaneTiltIcon, SpeakerHighIcon, SpeakerSlashIcon, XIcon} from '../iconos.ts';
import {Orden, PILDORA, type AreaElegible} from '../orden.tsx';
import {Dicho, type EstadoSer} from '../ser.tsx';
import {NIVEL} from '../ui.tsx';

/** Todo lo que hace falta para hablar con Torre: qué está diciendo, cómo está y cómo se le pregunta. Lo usan la sala y el acompañante de las demás pantallas. */
export function usarVoz(animo: Animo) {
  const [contesta, setContesta] = useState<Contesta | null>(null);
  const [hecho, setHecho] = useState<string | null>(null);
  const [pensando, setPensando] = useState(false);
  const {hablando, hayVoz, enVozAlta, decir, cambiarVoz} = usarHabla();

  const preguntar = useCallback(async (texto: string) => {
    if (!texto.trim()) return;
    setHecho(null);
    setPensando(true);
    const r = await accionPreguntar(texto).catch(() => ({ok: false as const, mensaje: 'No te oí bien: parece que no hay señal. Prueba otra vez.'}));
    setPensando(false);
    const c: Contesta = r.ok && r.datos ? r.datos : {dice: r.mensaje ?? 'Prueba otra vez.', animo: 'atento', lineas: []};
    setContesta(c);
    decir(c.dice);
  }, [decir]);

  /** Algo se logró: lo celebra un momento y vuelve a lo suyo. */
  const celebrar = useCallback((texto: string) => {
    setContesta(null);
    setHecho(texto);
    decir(texto);
    setTimeout(() => setHecho((h) => (h === texto ? null : h)), 7000);
  }, [decir]);

  const estado: EstadoSer = pensando ? 'pensando' : hecho ? 'celebra' : hablando ? 'hablando' : contesta ? contesta.animo : animo;
  return {contesta, hecho, pensando, estado, hayVoz, enVozAlta, cambiarVoz, preguntar, celebrar, decir, cerrar: () => { setContesta(null); setHecho(null); }};
}
export type Voz = ReturnType<typeof usarVoz>;

/** Lo que dice y lo que contesta. Si se le pidió algo, el borrador queda listo para enviar. */
export function Habla({voz, dice, areas, gente, zona, ahora, centrado = false}: {voz: Voz; dice: string[]; areas: AreaElegible[]; gente: Alguien[]; zona: string; ahora: Date; centrado?: boolean}) {
  const {contesta: c, hecho} = voz;
  const [primera, ...demas] = dice;
  const principal = hecho ?? c?.dice ?? primera;
  const caja = useRef<HTMLDivElement>(null);
  // Lo que contesta queda a la vista, sin que haya que ir a buscarlo.
  useEffect(() => { if (c || hecho) caja.current?.scrollIntoView({block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'}); }, [c, hecho]);
  return (
    <div ref={caja} aria-live="polite" className={`scroll-my-24 ${centrado ? 'text-center' : ''}`}>
      <p className="text-[1.1875rem] leading-snug font-medium tracking-[-0.015em] text-balance sm:text-[1.3125rem]"><Dicho texto={principal} /></p>
      {!c && !hecho && demas.length > 0 && <p className={`mt-1.5 max-w-[68ch] text-pretty text-tinta-2 ${centrado ? 'mx-auto' : ''}`}>{demas.join(' ')}</p>}
      {c && (
        <div className="entra mt-3 text-left">
          {c.lineas.length > 0 && (
            <ul className="hoja max-h-[22rem] divide-y divide-linea overflow-y-auto">
              {c.lineas.map((l, i) => {
                const cuerpo = (
                  <>
                    {l.areaClave ? <IconoArea clave={l.areaClave} className="size-8" tamano={17} /> : l.nivel && <span className={`mx-3 size-2 shrink-0 rounded-full ${NIVEL[l.nivel].punto}`} aria-hidden />}
                    <span className="min-w-0 flex-1"><span className="block leading-snug font-medium">{l.texto}</span>{l.detalle && <span className={`block text-[0.8125rem] ${l.nivel === 'rojo' ? 'text-rojo-tinta' : l.nivel === 'naranja' ? 'text-naranja-tinta' : 'text-tinta-2'}`}>{l.detalle}</span>}</span>
                    {l.ruta && <CaretRightIcon size={14} className="shrink-0 text-tinta-3" aria-hidden />}
                  </>
                );
                const clase = 'flex w-full items-center gap-3 px-3.5 py-2.5 text-left';
                return <li key={i}>{l.ruta ? <Link href={l.ruta} className={`${clase} hover:bg-suave`}>{cuerpo}</Link> : l.texto.startsWith('¿') ? <button type="button" className={`${clase} hover:bg-suave`} onClick={() => voz.preguntar(l.texto)}>{cuerpo}</button> : <div className={clase}>{cuerpo}</div>}</li>;
              })}
            </ul>
          )}
          {c.borrador && !c.dudas && (
            <div className="hoja mt-3 p-4 sm:p-5">
              <Orden key={JSON.stringify(c.borrador)} id="hablada" resumida inicial={c.borrador} areas={areas} gente={gente} zona={zona} ahora={ahora} alLograr={voz.celebrar} alCerrar={voz.cerrar} />
            </div>
          )}
          {c.dudas && <div className="mt-3 flex flex-wrap gap-2">{c.dudas.map((d) => <button key={d} type="button" className={PILDORA} onClick={() => voz.preguntar(`Encárgale a ${d} ${c.borrador?.titulo ?? ''}`)}>{d}</button>)}</div>}
        </div>
      )}
    </div>
  );
}

/** La línea para hablarle. Entiende preguntas y órdenes dichas como le salgan a la persona. */
export function Consola({voz, sugerencias, id = 'consola', enfocar = false}: {voz: Voz; sugerencias: string[]; id?: string; enfocar?: boolean}) {
  const [texto, setTexto] = useState('');
  const campo = useRef<HTMLInputElement>(null);
  const enviar = (t: string) => { void voz.preguntar(t); setTexto(''); };
  return (
    <div>
      <form className="flex items-center gap-1.5 rounded-full border border-linea-2 bg-[#0a1610] p-1.5 pl-5 transition-colors duration-150 focus-within:border-marca" onSubmit={(e) => { e.preventDefault(); enviar(texto); }}>
        <label className="sr-only" htmlFor={id}>Háblale a Torre</label>
        <input ref={campo} id={id} className="min-h-10 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-tinta-3" value={texto} maxLength={300} autoComplete="off" enterKeyHint="send" autoFocus={enfocar}
          placeholder="Pregunta o pide algo" onChange={(e) => setTexto(e.target.value)} />
        {(voz.contesta || voz.hecho) && !texto && <button type="button" className="boton boton-icono" aria-label="Volver al resumen" onClick={voz.cerrar}><XIcon size={17} aria-hidden /></button>}
        {voz.hayVoz && <button type="button" className="boton boton-icono" aria-pressed={voz.enVozAlta} aria-label="Que Torre hable en voz alta" title={voz.enVozAlta ? 'Habla en voz alta' : 'Está en silencio'} onClick={voz.cambiarVoz}>{voz.enVozAlta ? <SpeakerHighIcon size={19} className="text-marca" aria-hidden /> : <SpeakerSlashIcon size={19} aria-hidden />}</button>}
        <button className="boton w-11 shrink-0 !px-0 [@media(pointer:coarse)]:w-12" aria-label="Enviar" disabled={voz.pensando || !texto.trim()}><PaperPlaneTiltIcon size={18} weight="fill" aria-hidden /></button>
      </form>
      <div className="mt-2.5 flex flex-wrap justify-center gap-1.5">
        {sugerencias.map((s) => <button key={s} type="button" disabled={voz.pensando} className={`${PILDORA} text-tinta-2`} onClick={() => (s.endsWith('…') ? (setTexto(s.slice(0, -1)), campo.current?.focus()) : enviar(s))}>{s}</button>)}
      </div>
    </div>
  );
}
