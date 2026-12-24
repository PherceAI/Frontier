'use client';

import {useMemo, useRef, useState} from 'react';
import {accionPausarRutina, accionRecordar, accionRetirar} from '@/app/acciones.ts';
import {IconoArea} from '@/componentes/area.tsx';
import {CaretDownIcon, MagnifyingGlassIcon, PencilSimpleIcon, PlusIcon, RepeatIcon, XIcon} from '@/componentes/iconos.ts';
import {Encargar, Revisar} from '@/componentes/mando/encargar.tsx';
import {Orden, PILDORA, type AreaElegible} from '@/componentes/orden.tsx';
import {Aviso, Marca, Vacio} from '@/componentes/ui.tsx';
import {usarAccion} from '@/componentes/usar-accion.ts';
import {cuando} from '@/lib/fechas.ts';
import {quienLleva} from '@/lib/textos.ts';
import type {Alguien, Luz} from '@/nucleo/consultas.ts';
import type {encargosCerrados} from '@/nucleo/encargos.ts';
import {Rutina, type Ejemplo, type RutinaVista} from './rutina.tsx';

interface Abierta {id: string; pide: string; luz: Luz}
type Cerrada = Awaited<ReturnType<typeof encargosCerrados>>[number];
type Vista = 'abiertas' | 'rutinas' | 'cerradas';
const POR_PAGINA = 10;
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

const llano = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const queDias = (d: number[]) => (d.length === 7 ? 'Todos los días' : d.length === 5 && !d.includes(0) && !d.includes(6) ? 'De lunes a viernes' : d.length === 2 && d.includes(0) && d.includes(6) ? 'Sábados y domingos' : new Intl.ListFormat('es').format([...d.filter(Boolean), ...d.filter((x) => !x)].map((x) => DIAS[x])).replace(/^./, (c) => c.toUpperCase()));

function Fila({o, gente, fotos, zona, ahora, abierta, alAbrir, alLograr}: {o: Abierta; gente: Alguien[]; fotos: string[]; zona: string; ahora: Date; abierta: boolean; alAbrir: () => void; alLograr: (t: string) => void}) {
  const l = o.luz;
  const {ocupado, aviso, correr} = usarAccion(alLograr);
  const despues = l.activaEn > ahora;
  return (
    <li>
      <button type="button" aria-expanded={abierta} onClick={alAbrir} className="flex w-full items-center gap-3.5 px-4 py-3 text-left transition-colors duration-100 hover:bg-suave sm:px-5">
        <IconoArea clave={l.areaClave} />
        <span className="min-w-0 flex-1">
          <span className="block leading-snug font-medium">{l.titulo}</span>
          <span className="block text-[0.8125rem] text-tinta-2">{l.porRevisar ? `${l.quien} la terminó y espera que mires la foto` : l.motivo ? `${l.quien ?? l.area}: ${l.motivo.toLowerCase()}` : l.quien ? quienLleva(l, ahora) : `${l.area}, nadie se ha hecho cargo`}</span>
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1">
          <Marca nivel={despues ? null : l.nivel} texto={despues ? 'Más tarde' : l.porRevisar ? 'Por revisar' : l.estado === 'bloqueada' ? 'Pide ayuda' : l.venceEn < ahora ? 'Atrasada' : l.confirmada ? 'En marcha' : 'Sin responder'} />
          <span className="text-xs text-tinta-2">{cuando(l.venceEn, ahora, zona)}</span>
        </span>
        <CaretDownIcon size={15} className={`shrink-0 text-tinta-3 transition-transform duration-150 max-sm:hidden ${abierta ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      {abierta && (
        <div className="entra px-4 pb-4 sm:pr-5 sm:pl-[4.375rem]">
          <p className="max-w-[68ch] text-[0.8125rem] text-pretty text-tinta-2">{l.detalle && <>{l.detalle}. </>}{o.pide === 'Rutina' ? 'Nació de una rutina' : `La pidió ${o.pide}`}{l.evidencia === 'foto' ? ' y se cierra con foto' : ''}.</p>
          {l.porRevisar ? <Revisar id={l.id} titulo={l.titulo} fotos={fotos} alLograr={alLograr} /> : (
            <>
              <Encargar ids={[l.id]} area={l.areaClave} gente={gente} actual={l.quien} alLograr={alLograr} />
              <div className="mt-3 flex flex-wrap gap-2">
                {!despues && <button type="button" className="boton boton-2 boton-chico" disabled={ocupado} onClick={() => correr(() => accionRecordar(o.id, 'area'))}>Preguntar cómo va</button>}
                <button type="button" className="boton boton-2 boton-chico" disabled={ocupado} onClick={() => correr(() => accionRetirar(o.id))}>Ya no hace falta</button>
              </div>
            </>
          )}
          <Aviso aviso={aviso} />
        </div>
      )}
    </li>
  );
}

/** Todo lo que se pidió fuera de los eventos: lo abierto, lo que se repite solo y lo que ya se cumplió. */
export function Ordenes({ver, abiertas, cerradas, rutinas, ejemplos, areas, gente, fotos, zona, ahora}: {
  ver: string | null; abiertas: Abierta[]; cerradas: Cerrada[]; rutinas: RutinaVista[]; ejemplos: Ejemplo[]; areas: AreaElegible[]; gente: Alguien[]; fotos: Record<string, string[]>; zona: string; ahora: Date;
}) {
  const [vista, setVista] = useState<Vista>(ver && cerradas.some((c) => c.id === ver) ? 'cerradas' : 'abiertas');
  const [busca, setBusca] = useState('');
  const [area, setArea] = useState('');
  const [pagina, setPagina] = useState(0);
  const [abierta, setAbierta] = useState<string | null>(ver);
  const [crear, setCrear] = useState<'orden' | 'rutina' | null>(null);
  const [cambia, setCambia] = useState<Partial<RutinaVista> | null>(null);
  const [logro, setLogro] = useState<{ok: boolean; texto: string} | null>(null);
  const dialogo = useRef<HTMLDialogElement>(null);
  const {ocupado, aviso, correr} = usarAccion();

  const abrir = (que: 'orden' | 'rutina', r: Partial<RutinaVista> | null = null) => { setCrear(que); setCambia(r); setLogro(null); dialogo.current?.showModal(); };
  const cerrar = () => dialogo.current?.close();
  const alLograr = (texto: string) => { setLogro({ok: true, texto}); cerrar(); };
  const ir = (v: Vista) => { setVista(v); setPagina(0); };

  const pasa = (areaClave: string, ...textos: (string | null)[]) => (!area || areaClave === area) && (!busca || llano(textos.filter(Boolean).join(' ')).includes(llano(busca.trim())));
  const listas = useMemo(() => ({
    abiertas: abiertas.filter((o) => pasa(o.luz.areaClave, o.luz.titulo, o.luz.quien, o.pide, o.luz.area)).sort((a, b) => Number(b.id === ver) - Number(a.id === ver)),
    rutinas: rutinas.filter((r) => pasa(r.areaClave, r.titulo, r.persona, r.area)),
    cerradas: cerradas.filter((c) => pasa(c.areaClave, c.titulo, c.quien, c.pide, c.area)).sort((a, b) => Number(b.id === ver) - Number(a.id === ver)),
  }), [abiertas, rutinas, cerradas, busca, area, ver]);
  const total = listas[vista].length;
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const esta = Math.min(pagina, paginas - 1);
  const corte = <T,>(l: T[]) => l.slice(esta * POR_PAGINA, (esta + 1) * POR_PAGINA);
  const filtrado = Boolean(busca || area);

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Qué ver" className="flex gap-1.5">
          {([['abiertas', 'Abiertas', abiertas.length], ['rutinas', 'Rutinas', rutinas.length], ['cerradas', 'Terminadas', 0]] as const).map(([v, t, n]) => <button key={v} type="button" aria-pressed={vista === v} className={PILDORA} onClick={() => ir(v)}>{t}{n > 0 && <span className="font-normal text-tinta-2">{n}</span>}</button>)}
        </div>
        <button type="button" className="boton ml-auto max-sm:order-first max-sm:w-full" onClick={() => abrir(vista === 'rutinas' ? 'rutina' : 'orden')}><PlusIcon size={16} weight="bold" aria-hidden /> {vista === 'rutinas' ? 'Nueva rutina' : 'Nueva orden'}</button>
      </div>
      <div className="mb-4 grid gap-2 sm:grid-cols-[minmax(0,1fr)_14rem]">
        <label className="relative block"><span className="sr-only">Buscar</span><MagnifyingGlassIcon size={17} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-tinta-3" aria-hidden /><input type="search" className="campo !pl-10" value={busca} placeholder="Buscar por tarea o persona" onChange={(e) => { setBusca(e.target.value); setPagina(0); }} /></label>
        <select aria-label="Área" className="campo" value={area} onChange={(e) => { setArea(e.target.value); setPagina(0); }}><option value="">Todas las áreas</option>{areas.map((a) => <option key={a.clave} value={a.clave}>{a.nombre}</option>)}</select>
      </div>
      <Aviso aviso={logro ?? aviso} />
      {(logro ?? aviso) && <div className="h-3" />}

      {total === 0 && (filtrado ? <Vacio titulo="Nada coincide">Prueba con otra palabra o quita el filtro de área.</Vacio>
        : vista === 'abiertas' ? <Vacio titulo="No hay órdenes abiertas">Pide algo con «Nueva orden», o díselo a Torre: «Encárgale a Hugo cambiar el foco de la 204».</Vacio>
          : vista === 'cerradas' ? <Vacio titulo="Todavía no se termina ninguna">Aquí queda quién hizo cada cosa y si llegó a tiempo.</Vacio>
            : (
              <section className="hoja p-5 sm:p-6">
                <h2 className="text-base">Lo que se hace todos los días, que lo pida Torre</h2>
                <p className="mt-1 max-w-[60ch] text-pretty text-tinta-2">Una rutina aparece sola a su hora, busca quién la haga y te avisa si nadie la toma. Empieza con una de estas o crea la tuya.</p>
                <ul className="mt-4 grid gap-2 sm:grid-cols-2">{ejemplos.map((x) => <li key={x.titulo}><button type="button" className="flex w-full items-center gap-3 rounded-2xl border border-linea-2 p-3 text-left transition-colors duration-100 hover:border-marca" onClick={() => abrir('rutina', x)}><IconoArea clave={x.area} /><span className="min-w-0"><span className="block leading-snug font-medium">{x.titulo}</span><span className="block text-[0.8125rem] text-tinta-2">{queDias(x.dias)}, {x.desde} a {x.hasta}</span></span></button></li>)}</ul>
              </section>
            ))}

      {total > 0 && (
        <ul className="hoja divide-y divide-linea overflow-hidden">
          {vista === 'abiertas' && corte(listas.abiertas).map((o) => <Fila key={o.id} o={o} gente={gente} fotos={fotos[o.luz.id] ?? []} zona={zona} ahora={ahora} abierta={abierta === o.id} alAbrir={() => setAbierta(abierta === o.id ? null : o.id)} alLograr={alLograr} />)}
          {vista === 'cerradas' && corte(listas.cerradas).map((c) => (
            <li key={c.id} className="flex items-center gap-3.5 px-4 py-3 sm:px-5">
              <IconoArea clave={c.areaClave} />
              <span className="min-w-0 flex-1"><span className="block leading-snug font-medium">{c.titulo}</span><span className="block text-[0.8125rem] text-tinta-2">{c.estado === 'cancelada' ? 'Se retiró antes de hacerse' : `${c.quien}, ${cuando(c.cerradaEn!, ahora, zona)}`}</span></span>
              <Marca nivel={c.estado === 'cancelada' ? null : c.cerradaEn! <= c.venceEn ? 'verde' : 'amarillo'} texto={c.estado === 'cancelada' ? 'Retirada' : c.cerradaEn! <= c.venceEn ? 'A tiempo' : 'Llegó tarde'} />
            </li>
          ))}
          {vista === 'rutinas' && corte(listas.rutinas).map((r) => (
            <li key={r.id} className="flex items-center gap-3.5 px-4 py-3 sm:px-5">
              <span className={r.activa ? '' : 'opacity-50'}><IconoArea clave={r.areaClave} /></span>
              <span className="min-w-0 flex-1"><span className="block leading-snug font-medium">{r.titulo}</span><span className="block text-[0.8125rem] text-tinta-2">{r.activa ? `${queDias(r.dias)}, ${r.desde} a ${r.hasta}` : 'En pausa'}. {r.persona ?? r.area}</span></span>
              <button type="button" className="boton boton-icono" aria-label={`Cambiar ${r.titulo}`} onClick={() => abrir('rutina', r)}><PencilSimpleIcon size={18} aria-hidden /></button>
              <button type="button" role="switch" aria-checked={r.activa} aria-label={`Rutina ${r.titulo}`} disabled={ocupado} className="interruptor" onClick={() => correr(() => accionPausarRutina(r.id, !r.activa))} />
            </li>
          ))}
        </ul>
      )}
      {paginas > 1 && (
        <nav aria-label="Páginas" className="mt-4 flex items-center justify-center gap-3 text-[0.8125rem]">
          <button type="button" className="boton boton-2 boton-chico" disabled={!esta} onClick={() => setPagina(esta - 1)}>Anterior</button>
          <span className="text-tinta-2">{esta + 1} de {paginas}</span>
          <button type="button" className="boton boton-2 boton-chico" disabled={esta >= paginas - 1} onClick={() => setPagina(esta + 1)}>Siguiente</button>
        </nav>
      )}

      <dialog ref={dialogo} aria-labelledby="titulo-dialogo" onClick={(e) => e.target === e.currentTarget && cerrar()} onClose={() => setCrear(null)}
        className="cajon fixed inset-x-0 top-auto bottom-0 m-0 max-h-[92dvh] w-full max-w-none overflow-y-auto overscroll-contain rounded-t-3xl bg-papel text-tinta sm:inset-y-2 sm:right-2 sm:left-auto sm:max-h-none sm:w-[29rem] sm:rounded-3xl">
        {crear && (
          <div className="px-5 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
            <div className="mb-3 flex items-center justify-between"><h2 id="titulo-dialogo" className="flex items-center gap-2 text-base">{crear === 'rutina' && <RepeatIcon size={18} aria-hidden />}{crear === 'orden' ? 'Nueva orden' : cambia?.id ? 'Cambiar rutina' : 'Nueva rutina'}</h2><button type="button" aria-label="Cerrar" className="boton boton-icono" onClick={cerrar}><XIcon size={18} weight="bold" aria-hidden /></button></div>
            {crear === 'orden' ? <Orden areas={areas} gente={gente} zona={zona} ahora={ahora} alLograr={alLograr} /> : <Rutina inicial={cambia ?? {}} areas={areas} gente={gente} alLograr={alLograr} />}
          </div>
        )}
      </dialog>
    </>
  );
}
