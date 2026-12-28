'use client';

import Link from 'next/link';
import {useCallback, useEffect, useRef, useState} from 'react';
import {IconoArea} from '@/componentes/area.tsx';
import {Cuenta} from '@/componentes/cuenta.tsx';
import {usarHabla} from '@/componentes/habla.ts';
import {CalendarBlankIcon, CaretDownIcon, CaretLeftIcon, CaretRightIcon, ListChecksIcon, PaperPlaneTiltIcon, XIcon} from '@/componentes/iconos.ts';
import type {AreaElegible} from '@/componentes/orden.tsx';
import {Dibujo, Dicho, Ser, type EstadoSer} from '@/componentes/ser.tsx';
import {guiaLibre, guiaLogro, guiaTarea, type Situacion} from '@/lib/guia.ts';
import type {Medida} from '@/lib/puntos.ts';
import {Companero, Otras, type EnOtra} from './companero.tsx';
import {Manos, type DatosTarea} from './manos.tsx';
import {elDeAhora, Pedidos, type Pedido} from './pedidos.tsx';
import {Pedir, type DeSiempre} from './pedir.tsx';

interface Luego {id: string; titulo: string; evento: string; orden: string | null; hora: string; esHoy: boolean; areaClave: string}
export interface EventoCorto {id: string; titulo: string; cuando: string; lugar: string; confirmado: boolean}
interface Logro {texto: string; bien: boolean; sigue?: string}
const LOGRO_MS = 3000;
const n = (k: number, uno: string) => `${k} ${uno}${k === 1 ? '' : 's'}`;

/** Torre al frente y una sola cosa a la vez. Si no hay nada, saluda; si hay algo, pregunta; si la persona pidió algo, le cuenta cómo va. Lo demás queda guardado en «Mi día». */
export function Enfoque({cabecera, situacion, tareas, luego, otras, pedidos, areas, siempre, eventos, recien, zona, ahora}: {
  cabecera: React.ReactNode; situacion: Situacion; tareas: DatosTarea[]; luego: Luego[]; otras: EnOtra[]; pedidos: Pedido[]; areas: AreaElegible[]; siempre: DeSiempre[];
  eventos: {hoy: EventoCorto[]; proximo: EventoCorto | null}; /** Alguien tomó lo que esta persona tenía: ya no tiene que ir. */ recien: string | null; zona: string; ahora: Date;
}) {
  const {hechas, sinArea, enTurno, nombre} = situacion;
  const [elegida, setElegida] = useState<{id: string; aMano: boolean} | null>(null);
  const [vista, setVista] = useState<'ahora' | 'dia' | 'pedidos'>('ahora');
  const [pedido, setPedido] = useState<string | null>(null);
  const [visto, setVisto] = useState<string | null>(null);
  const [logro, setLogro] = useState<Logro | null>(null);
  const [vaDiciendo, setVaDiciendo] = useState<string | null>(null);
  const [medida, setMedida] = useState<Medida | null>(null);
  const [abre, setAbre] = useState<'torre' | 'pedir' | null>(null);
  const habla = usarHabla();
  const {decir} = habla;
  /** Comenta lo que la persona va haciendo y lo muestra en su cara. Sin nada, vuelve a lo suyo. */
  const alAvanzar = useCallback((texto: string | null, m: Medida | null = null) => { setVaDiciendo(texto); setMedida(m); }, []);

  const pendientes = tareas.filter((t) => !t.bloqueo && !t.deOtro);
  const deOtros = tareas.filter((t) => !t.bloqueo && t.deOtro);
  const avisadas = tareas.filter((t) => t.bloqueo);
  // La tarea en pantalla no cambia sola: si llega otra más urgente, no se pierde lo que se estaba contando. Se suelta si ya se cerró o si la tomó otra persona, salvo que la haya abierto a propósito.
  const suya = elegida && tareas.find((x) => x.id === elegida.id && (elegida.aMano || (!x.deOtro && !x.sinQuien)));
  const t = suya ?? pendientes[0] ?? null;
  if (!logro && t && elegida?.id !== t.id) { setElegida({id: t.id, aMano: false}); alAvanzar(null); }
  const i = t ? pendientes.indexOf(t) : -1;
  const ir = (paso: number) => { alAvanzar(null); setElegida({id: pendientes[(i + paso + pendientes.length) % pendientes.length].id, aMano: true}); };
  /** Mientras hace una cosa, alguien le pregunta por otra. */
  const nueva = t && !t.esperaMi ? pendientes.find((x) => x !== t && x.esperaMi) : null;
  const suPedido = elDeAhora(pedidos, pedido);

  const siguiente = pendientes.find((x) => x !== t && !x.preguntando)?.titulo ?? null;
  const contexto = useRef({hechas, siguiente, pide: t?.pide ?? null});
  contexto.current = {hechas, siguiente, pide: t?.pide ?? null};
  const alGuardar = useCallback((texto: string, bien: boolean, sigue?: string) => {
    const c = contexto.current;
    setLogro({texto: bien ? `¡Listo, ${nombre}!` : texto, bien, sigue: sigue ?? (bien ? guiaLogro(c.hechas + 1, c.siguiente, c.pide) : undefined)});
    setElegida(null);
    alAvanzar(null);
  }, [nombre]);
  useEffect(() => {
    if (!logro) return;
    decir(`${logro.texto}. ${logro.sigue ?? ''}`);
    const id = setTimeout(() => setLogro(null), LOGRO_MS);
    return () => clearTimeout(id);
  }, [logro]);

  // Al marcar el turno, Torre lo recibe o lo despide.
  const antes = useRef(enTurno);
  useEffect(() => {
    if (antes.current === enTurno) return;
    antes.current = enTurno;
    setLogro(enTurno ? {texto: `Empezamos, ${nombre}`, bien: true, sigue: pendientes.length ? `Te ${pendientes.length === 1 ? 'toca 1 cosa' : `tocan ${pendientes.length} cosas`}. Vamos una por una.` : 'Por ahora no hay nada. Yo te aviso.'}
      : {texto: `Hasta pronto, ${nombre}`, bien: true, sigue: hechas ? `Hoy hiciste ${n(hechas, 'tarea')}. Buen trabajo.` : 'Descansa.'});
  }, [enTurno]);

  const viendo = vista === 'dia' ? 'dia' : vista === 'pedidos' && suPedido ? 'pedidos' : t ? 'tarea' : suPedido ? 'pedidos' : 'nada';
  const enOtra = otras.find((o) => o.faltan)?.nombre ?? null;
  const dice = vaDiciendo ?? (viendo === 'pedidos' ? suPedido!.va.dice : t ? guiaTarea(t, situacion, ahora) : recien ?? guiaLibre(situacion, {avisadas: avisadas.length, enOtra}));
  // Lo dice en voz alta al cambiar de asunto o de noticia, no con cada tecla.
  const loDicho = viendo === 'tarea' ? `${t!.id}:${t!.esMia}:${t!.pregunta}:${t!.preguntando}` : dice;
  useEffect(() => { if (!logro && viendo !== 'dia') decir(viendo === 'tarea' ? `${t!.titulo}. ${dice}` : dice); }, [loDicho, Boolean(logro)]);
  const estado: EstadoSer = logro ? (logro.bien ? 'celebra' : 'hablando')
    : viendo === 'pedidos' ? ({bien: habla.hablando ? 'hablando' : 'calma', busca: 'pensando', apuro: 'alerta', listo: 'celebra'} as const)[suPedido!.va.animo]
    : !enTurno && !t ? 'duerme' : habla.hablando ? 'hablando' : t?.preguntando || t?.sinQuien ? 'pensando' : t && (t.vencida || t.cambio || t.devuelta) ? 'atento' : 'calma';

  const conVoz = !logro && viendo !== 'dia';
  const grande = viendo === 'nada';
  const hoja = 'mx-auto flex w-full max-w-[34rem] flex-1 flex-col gap-3 px-4 pt-5 pb-[max(1rem,env(safe-area-inset-bottom))] sm:flex-none';
  const pedir = (marca: boolean, texto = 'Pedir algo') => !sinArea && <button type="button" className={`boton boton-grande w-full ${marca ? 'boton-marca' : 'boton-2'}`} onClick={() => setAbre('pedir')}><PaperPlaneTiltIcon size={18} aria-hidden /> {texto}</button>;

  // ---------- lo que está guardado ----------
  const fila = (x: {id: string; titulo: string; evento: string; areaClave: string}, detalle: string, tono: string, alTocar?: (() => void) | string | null) => {
    const cuerpo = <><IconoArea clave={x.areaClave} className="size-10" tamano={20} /><span className="min-w-0 flex-1"><span className="block leading-snug font-medium">{x.titulo}</span><span className="block text-[0.8125rem] text-tinta-2">{x.evento}</span><span className={`block text-[0.8125rem] ${tono}`}>{detalle}</span></span>{alTocar && <CaretRightIcon size={15} className="text-tinta-3" aria-hidden />}</>;
    return <li key={x.id}>{typeof alTocar === 'string' ? <Link href={alTocar} className="flex items-center gap-3.5 py-3.5">{cuerpo}</Link> : alTocar ? <button type="button" className="flex w-full items-center gap-3.5 py-3.5 text-left" onClick={alTocar}>{cuerpo}</button> : <div className="flex items-center gap-3.5 py-3.5">{cuerpo}</div>}</li>;
  };
  const abrir = (id: string) => () => { setElegida({id, aMano: true}); alAvanzar(null); setVista('ahora'); };
  const noticia: {texto: string; lee?: boolean; alTocar: () => void} | null = nueva ? {texto: `${nueva.encargo ?? nueva.pide ?? 'Torre'} te necesita en otra cosa`, alTocar: abrir(nueva.id)}
    : recien && recien !== visto ? {texto: recien, lee: true, alTocar: () => setVisto(recien)}
    : suPedido ? {texto: suPedido.va.pregunta ? suPedido.va.dice : `Tu pedido: ${suPedido.va.mano.titulo.charAt(0).toLowerCase()}${suPedido.va.mano.titulo.slice(1)}`, alTocar: () => setVista('pedidos')} : null;
  const grupo = (titulo: string, filas: React.ReactNode[]) => filas.length > 0 && <><h2 className="mt-6 text-lg first:mt-0">{titulo}</h2><ul className="mt-1 divide-y divide-linea">{filas}</ul></>;
  const lista = (x: DatosTarea) => (x.cambio ?? (x.devuelta ? x.nota ?? 'Falta un detalle' : x.vencida ? 'Se pasó la hora' : x.preguntando ? `Le pregunté a ${x.preguntando}, para ${x.plazo}` : `${x.esMia ? 'Vas tú, para' : x.esperaMi ? 'Espera tu respuesta, para' : 'Nadie la tiene, para'} ${x.plazo}`));
  const otrosDias = luego.filter((x) => !x.esHoy);
  const tocanHoy = pendientes.length + luego.filter((x) => x.esHoy).length;
  const hayDia = tareas.length + luego.length + eventos.hoy.length + (enOtra ? 1 : 0) > 0;
  const miDia = [tocanHoy && n(tocanHoy, 'tarea'), eventos.hoy.length && n(eventos.hoy.length, 'evento')].filter(Boolean).join(' y ');
  const proximo = eventos.hoy.length === 1 ? `Hoy, ${eventos.hoy[0].titulo}` : eventos.hoy.length ? `Hoy hay ${eventos.hoy.length}` : eventos.proximo ? `${eventos.proximo.titulo}, ${eventos.proximo.cuando}` : 'No hay nada apuntado';
  const guardado = 'flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition-colors duration-100 hover:bg-suave';
  const alla = (Icono: typeof ListChecksIcon, titulo: string, detalle: string) => <><Icono size={22} className="shrink-0 text-tinta-2" aria-hidden /><span className="min-w-0 flex-1"><span className="block text-base leading-snug font-medium">{titulo}</span><span className="block truncate text-[0.875rem] text-tinta-2">{detalle}</span></span><CaretRightIcon size={17} className="text-tinta-3" aria-hidden /></>;
  const puertas = (
    <div className="hoja divide-y divide-linea overflow-hidden">
      {hayDia && <button type="button" className={guardado} onClick={() => setVista('dia')}>{alla(ListChecksIcon, 'Mi día', miDia || 'Lo que tienes más adelante')}</button>}
      <Link href="/turno/eventos" className={guardado}>{alla(CalendarBlankIcon, 'Eventos', proximo)}</Link>
    </div>
  );

  return (
    <main className="flex flex-1 flex-col">
      {/* Todo lo de arriba va sobre el naranja: quién eres y qué dice Torre. */}
      <header className={`pintada px-4 pt-[max(0.75rem,env(safe-area-inset-top))] ${grande && conVoz ? 'pb-10' : 'pb-4'}`}>
        {conVoz && grande && <Dibujo dice={dice} />}
        <div className="mx-auto w-full max-w-lg">
          {cabecera}
          {/* Al tocar la cara, en qué más puede ayudar. */}
          {conVoz && (
            <div className={grande ? 'mt-7' : 'mt-4 flex items-center gap-3.5'}>
              {abre === 'torre' ? <span className={`block shrink-0 ${grande ? 'size-28' : 'size-15'}`} />
                : <button type="button" className="block shrink-0 rounded-[31%]" aria-label="Hablar con Torre" onClick={() => setAbre('torre')}><Ser estado={estado} medida={medida} className={grande ? 'size-28' : 'size-15'} /></button>}
              <div className="min-w-0 flex-1" aria-live="polite">
                {grande ? <h1 className="mt-6 max-w-[17em] !text-[1.75rem] text-pretty"><Dicho texto={dice} /></h1> : <p className="text-[1.0625rem] leading-snug font-medium tracking-[-0.012em] text-pretty"><Dicho texto={dice} /></p>}
              </div>
            </div>
          )}
          {/* Llegó otra cosa, o se movió lo que pidió: se dice aquí y no le quita lo que está haciendo. */}
          {conVoz && viendo === 'tarea' && noticia && (
            <button key={noticia.texto} type="button" className="guardado entra mt-3.5 w-full justify-between text-left" onClick={noticia.alTocar}>
              <span className={`min-w-0 ${noticia.lee ? 'py-1.5 leading-snug' : 'truncate'}`}>{noticia.texto}</span>{noticia.lee ? <XIcon size={16} className="shrink-0" aria-label="Entendido" /> : <CaretRightIcon size={16} className="shrink-0" aria-hidden />}
            </button>
          )}
        </div>
      </header>

      {logro ? (
        <div className="relative flex flex-1 flex-col items-center justify-center overflow-hidden px-4 pb-28 text-center" role="status">
          <Dibujo dice={logro.texto} className="!h-52 !w-78 opacity-40" />
          <Ser estado={estado} className="size-36" />
          <p className="mt-6 text-[1.75rem] leading-tight tracking-[-0.035em] text-balance">{logro.texto}</p>
          {logro.sigue && <p className="mt-2 max-w-[30ch] text-base text-balance text-tinta-2"><Dicho texto={logro.sigue} /></p>}
        </div>
      ) : viendo === 'dia' ? (
        <section className={`${hoja} entra`}>
          <h1>Mi día</h1>
          {hayDia ? (
            <div className="hoja p-5">
              {grupo('Ahora', pendientes.map((x) => fila(x, lista(x), x.cambio || x.vencida || x.devuelta ? 'font-medium text-naranja-tinta' : 'text-tinta-2', abrir(x.id))))}
              {grupo('Espera a Gerencia', avisadas.map((x) => fila(x, `${x.bloqueo}. ${x.ayuda ?? ''}`, 'font-medium text-amarillo-tinta', abrir(x.id))))}
              <Otras otras={otras} />
              {grupo('Hoy en la casa', eventos.hoy.map((x) => (
                <li key={x.id}><Link href={`/orden/${x.id}?de=turno`} className="flex items-center gap-3.5 py-3.5"><span className="w-10 shrink-0 font-medium">{x.cuando}</span><span className="min-w-0 flex-1"><span className="block leading-snug font-medium">{x.titulo}</span><span className="block text-[0.8125rem] text-tinta-2">{[x.lugar, !x.confirmado && 'sin confirmar'].filter(Boolean).join(', ')}</span></span><CaretRightIcon size={15} className="text-tinta-3" aria-hidden /></Link></li>
              )))}
              {grupo('Las lleva el equipo', deOtros.map((x) => fila(x, `${x.confirmada ? 'Va' : 'Le pregunté a'} ${x.tomadaPor}, para ${x.plazo}`, 'text-tinta-2', abrir(x.id))))}
              {grupo('Más tarde', luego.filter((x) => x.esHoy).map((x) => fila(x, `Desde ${x.hora}`, 'text-tinta-2', x.orden)))}
              {otrosDias.length > 0 && (
                <details className="mt-3 first:mt-0">
                  <summary className="quieto -ml-1.5">Otros días: {n(otrosDias.length, 'tarea')} <CaretDownIcon size={14} aria-hidden /></summary>
                  <ul className="divide-y divide-linea">{otrosDias.map((x) => fila(x, `Desde ${x.hora}`, 'text-tinta-2', x.orden))}</ul>
                </details>
              )}
            </div>
          ) : <p className="text-tinta-2">Hoy no tienes nada apuntado.</p>}
          {suPedido && <button type="button" className={`hoja ${guardado}`} onClick={() => setVista('pedidos')}>{alla(PaperPlaneTiltIcon, 'Lo que pediste', suPedido.va.mano.titulo)}</button>}
          <Link href="/turno/eventos" className={`hoja ${guardado}`}>{alla(CalendarBlankIcon, 'Calendario de eventos', proximo)}</Link>
          <div className="sticky bottom-4 mt-auto pt-6"><button className="boton boton-grande w-full" onClick={() => setVista('ahora')}>Volver</button></div>
        </section>
      ) : viendo === 'tarea' ? (
        <>
          <div className="mx-auto w-full max-w-[34rem] px-4 pt-4">
            <section key={`q${t!.id}`} className="entra">
              <div className="flex items-start justify-between gap-2">
                <h1 className="min-w-0 pt-1 !text-[1.625rem]">{t!.titulo}</h1>
                {pendientes.length > 1 && i >= 0 && (
                  <span className="-mr-2 flex shrink-0">
                    <button type="button" aria-label="Anterior" className="boton boton-icono" onClick={() => ir(-1)}><CaretLeftIcon size={18} aria-hidden /></button>
                    <button type="button" aria-label="Siguiente" className="boton boton-icono" onClick={() => ir(1)}><CaretRightIcon size={18} aria-hidden /></button>
                  </span>
                )}
              </div>
              <p className="mt-1 leading-snug text-tinta-2">{[t!.evento, t!.empieza].filter(Boolean).join(', ')}{t!.orden && <>. <Link href={t!.orden} className="enlace inline-block py-1">Ver el evento</Link></>}</p>
              <div className="mt-1 -mb-3 flex min-h-11 items-center justify-between gap-3">
                {t!.bloqueo ? <span /> : t!.vencida ? <span className="pastilla h-8 bg-naranja-suave text-sm text-naranja-tinta">Se pasó la hora</span> : <span className="text-tinta-2">Para {t!.plazo}. Quedan <Cuenta hasta={t!.venceEn} ahora={ahora} className="ml-0.5 text-lg text-tinta" /></span>}
                <button type="button" className="quieto -mr-1.5 shrink-0" onClick={() => setVista('dia')}><ListChecksIcon size={18} aria-hidden /> {i >= 0 && pendientes.length > 1 ? `${i + 1} de ${pendientes.length}` : 'Mi día'}</button>
              </div>
            </section>
          </div>
          <section key={t!.id} className={`${hoja} entra`}>
            <Manos key={`${t!.id}:${t!.esMia}:${t!.preguntando}`} t={t!} zona={zona} juntas={t!.esMia || t!.deOtro || t!.esperaMi ? [] : pendientes.filter((x) => x.grupo === t!.grupo && !x.esMia).map((x) => x.id)} alGuardar={alGuardar} alAvanzar={alAvanzar} />
          </section>
        </>
      ) : viendo === 'pedidos' ? (
        <section className={`${hoja} entra`}>
          <Pedidos pedidos={pedidos} elegido={pedido} alElegir={setPedido} />
          <div className="mt-auto grid gap-3 pt-4">
            {t ? <button type="button" className="boton boton-grande" onClick={() => setVista('ahora')}>Volver a mi tarea</button> : puertas}
            {pedir(false, 'Pedir otra cosa')}
          </div>
        </section>
      ) : (
        <section className={hoja}>
          {puertas}
          <div className="mt-auto pt-4">{pedir(enTurno)}</div>
        </section>
      )}

      {abre === 'torre' && <Companero nombre={nombre} voz={habla} puedePedir={!sinArea} alPedir={() => setAbre('pedir')} alVerMiDia={() => { setAbre(null); setVista('dia'); }} alCerrar={() => setAbre((a) => (a === 'torre' ? null : a))} />}
      {abre === 'pedir' && <Pedir areas={areas} siempre={siempre} zona={zona} alCerrar={() => setAbre(null)} alLograr={(a) => { setAbre(null); setPedido(null); setVista('pedidos'); setLogro({texto: 'Ya lo pedí', bien: true, sigue: a ? `Le pregunté a ${a.split(' ')[0]}. Te digo apenas conteste.` : 'Estoy buscando quién vaya. Te digo apenas haya alguien.'}); }} />}
    </main>
  );
}
