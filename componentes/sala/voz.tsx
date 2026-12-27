'use client';

import Link from 'next/link';
import {useCallback, useEffect, useRef, useState} from 'react';
import {accionMandar, accionPreguntar} from '@/app/acciones.ts';
import {loQueCambia} from '@/lib/textos.ts';
import type {Alguien} from '@/nucleo/consultas.ts';
import type {Contesta} from '@/nucleo/conversar.ts';
import type {Animo} from '@/nucleo/parte.ts';
import {IconoArea} from '../area.tsx';
import {usarHabla} from '../habla.ts';
import {CaretRightIcon, PaperPlaneTiltIcon, SpeakerHighIcon, SpeakerSlashIcon, XIcon} from '../iconos.ts';
import {Orden, type AreaElegible} from '../orden.tsx';
import {Dicho, type EstadoSer} from '../ser.tsx';
import {Aviso, NIVEL} from '../ui.tsx';
import {usarAccion} from '../usar-accion.ts';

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

/** Lo que dice. De entrada saluda y cuenta cómo va todo; después, lo que contesta. */
export function Habla({voz, saluda, dice}: {voz: Voz; /** Solo en la sala: es el título de la pantalla. */ saluda?: string; dice: string[]}) {
  const {contesta: c, hecho} = voz;
  const caja = useRef<HTMLDivElement>(null);
  const suyo = hecho ?? c?.dice ?? null;
  const todo = suyo ?? dice.join(' ');
  const hablado = 'text-base leading-snug font-medium tracking-[-0.012em] text-pretty lg:text-lg lg:tracking-[-0.02em] lg:text-balance';
  // Lo que contesta queda a la vista, sin que haya que ir a buscarlo.
  useEffect(() => { if (suyo) caja.current?.scrollIntoView({block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'}); }, [suyo]);
  return (
    <div ref={caja} aria-live="polite" className="min-w-0 flex-1 scroll-my-24 self-center">
      {saluda && <h1 className={suyo ? 'sr-only' : 'max-lg:saluda max-lg:al-lado'}>{saluda}</h1>}
      <p data-largo={todo.length > 96 ? '' : undefined} className={!saluda ? hablado : suyo ? `${hablado} max-lg:al-lado` : 'max-lg:dice lg:mx-auto lg:mt-1.5 lg:max-w-[60ch] lg:text-base lg:text-pretty lg:text-tinta-2'}><Dicho texto={todo} /></p>
    </div>
  );
}

/** Otra aplicación ya lo tiene pendiente y sabe hacerlo: se pide desde aquí. */
function DesdeAlla({hacer, alLograr, prefiereOrden}: {hacer: NonNullable<Contesta['hacer']>; alLograr: (texto: string) => void; prefiereOrden: (() => void) | null}) {
  const {ocupado, aviso, correr} = usarAccion(alLograr);
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 lg:justify-center">
        {hacer.acciones.map((x, i) => <button key={x.clave} type="button" className={`boton boton-chico ${i ? 'boton-2' : ''}`} disabled={ocupado} onClick={() => correr(() => accionMandar(hacer.origen, x.clave))}>{x.texto}</button>)}
        {prefiereOrden && <button type="button" className="quieto" disabled={ocupado} onClick={prefiereOrden}>Prefiero crear una orden</button>}
      </div>
      {loQueCambia(hacer.acciones).map((x) => <p key={x} className="mt-2 text-[0.8125rem] text-pretty text-tinta-2 lg:text-center">{x}</p>)}
      <Aviso aviso={aviso} />
    </div>
  );
}

/** Los datos detrás de lo que contestó. Si se le pidió algo, el borrador queda listo para enviar. */
export function Respuesta({voz, areas, gente, zona, ahora}: {voz: Voz; areas: AreaElegible[]; gente: Alguien[]; zona: string; ahora: Date}) {
  const c = voz.contesta;
  const [conOrden, setConOrden] = useState<Contesta | null>(null);
  if (!c) return null;
  const deAlla = c.hacer && conOrden !== c ? c.hacer : null;
  return (
    <div className="entra mt-4 text-left empty:hidden">
      {c.lineas.length > 0 && (
        <ul className="hoja max-h-[22rem] divide-y divide-linea overflow-y-auto">
          {c.lineas.map((l, i) => {
            const cuerpo = (
              <>
                {l.areaClave ? <span className="relative shrink-0"><IconoArea clave={l.areaClave} className="size-8" tamano={17} />{(l.nivel === 'rojo' || l.nivel === 'naranja') && <span className={`absolute -top-0.5 -right-0.5 size-2.5 rounded-full border-2 border-papel ${NIVEL[l.nivel].punto}`} aria-hidden />}</span> : l.nivel && <span className={`mx-3 size-2 shrink-0 rounded-full ${NIVEL[l.nivel].punto}`} aria-hidden />}
                <span className="min-w-0 flex-1"><span className="block leading-snug font-medium">{l.texto}</span>{l.detalle && <span className={`block text-[0.8125rem] ${l.nivel === 'rojo' ? 'text-rojo-tinta' : 'text-tinta-2'}`}>{l.detalle}</span>}</span>
                {l.ruta && <CaretRightIcon size={14} className="shrink-0 text-tinta-3" aria-hidden />}
              </>
            );
            const clase = 'flex w-full items-center gap-3 px-3.5 py-2.5 text-left';
            return <li key={i}>{l.ruta ? <Link href={l.ruta} className={`${clase} hover:bg-suave`}>{cuerpo}</Link> : l.texto.startsWith('¿') ? <button type="button" className={`${clase} hover:bg-suave`} onClick={() => voz.preguntar(l.texto)}>{cuerpo}</button> : <div className={clase}>{cuerpo}</div>}</li>;
          })}
        </ul>
      )}
      {deAlla && <DesdeAlla key={deAlla.origen} hacer={deAlla} alLograr={voz.celebrar} prefiereOrden={c.borrador ? () => setConOrden(c) : null} />}
      {c.borrador && !c.dudas && !deAlla && (
        <div className="hoja p-4 sm:p-5">
          <Orden key={JSON.stringify(c.borrador)} id="hablada" resumida inicial={c.borrador} areas={areas} gente={gente} zona={zona} ahora={ahora} alLograr={voz.celebrar} alCerrar={voz.cerrar} />
        </div>
      )}
      {c.dudas && <div className="flex flex-wrap gap-2">{c.dudas.map((d) => <button key={d} type="button" className="pildora" onClick={() => voz.preguntar(`Encárgale a ${d} ${c.borrador?.titulo ?? ''}`)}>{d}</button>)}</div>}
    </div>
  );
}

/** La línea para hablarle. Entiende preguntas y órdenes dichas como le salgan a la persona. */
export function Consola({voz, sugerencias, id = 'consola', enfocar = false}: {voz: Voz; sugerencias: string[]; id?: string; enfocar?: boolean}) {
  const [texto, setTexto] = useState('');
  // Las ideas salen al ir a escribir, no antes.
  const [ideas, setIdeas] = useState(enfocar);
  const campo = useRef<HTMLInputElement>(null);
  const enviar = (t: string) => { void voz.preguntar(t); setTexto(''); };
  return (
    <div>
      <form className="pide p-1.5 pl-4" data-piensa={voz.pensando ? '' : undefined} onSubmit={(e) => { e.preventDefault(); enviar(texto); }}>
        <span className="ser-aro" aria-hidden><i /></span>
        <label className="sr-only" htmlFor={id}>Háblale a Torre</label>
        <input ref={campo} id={id} className="min-h-10 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-tinta-3" value={texto} maxLength={300} autoComplete="off" enterKeyHint="send" autoFocus={enfocar} onFocus={() => setIdeas(true)}
          placeholder="Pregunta o pide algo" onChange={(e) => setTexto(e.target.value)} />
        {(voz.contesta || voz.hecho) && !texto && <button type="button" className="boton boton-icono" aria-label="Volver al resumen" onClick={voz.cerrar}><XIcon size={17} aria-hidden /></button>}
        {voz.hayVoz && <button type="button" className="boton boton-icono" aria-pressed={voz.enVozAlta} aria-label="Que Torre hable en voz alta" title={voz.enVozAlta ? 'Habla en voz alta' : 'Está en silencio'} onClick={voz.cambiarVoz}>{voz.enVozAlta ? <SpeakerHighIcon size={19} className="text-tinta" aria-hidden /> : <SpeakerSlashIcon size={19} aria-hidden />}</button>}
        <button className="boton w-10 shrink-0 !px-0 [@media(pointer:coarse)]:w-11" aria-label="Enviar" disabled={voz.pensando || !texto.trim()}><PaperPlaneTiltIcon size={18} weight="fill" aria-hidden /></button>
      </form>
      {ideas && <div className="entra mt-2.5 flex flex-wrap gap-1.5 lg:justify-center">
        {sugerencias.map((s) => <button key={s} type="button" disabled={voz.pensando} className="pildora" onClick={() => (s.endsWith('…') ? (setTexto(s.slice(0, -1)), campo.current?.focus()) : enviar(s))}>{s}</button>)}
      </div>}
    </div>
  );
}
