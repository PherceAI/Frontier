'use client';

import {useMemo, useState} from 'react';
import type {Alguien} from '@/nucleo/consultas.ts';
import type {Cosa, Presente, ZonaViva} from '@/nucleo/mapa.ts';
import {CaretDownIcon, CheckIcon, PlusIcon} from '../iconos.ts';
import {Encargar} from '../mando/encargar.tsx';
import {Orden, type AreaElegible} from '../orden.tsx';
import {Ficha} from '../sala/asuntos.tsx';
import {Avatar, Marca} from '../ui.tsx';

interface Comun {gente: Alguien[]; areas: AreaElegible[]; zona: string; ahora: Date}
const EN_VISTA = 4;

/** Todas las zonas, de la que más pide a la que está tranquila. */
export function Lista({nombre, resumen, zonas, fuera, entrar}: {nombre: string; resumen: string; zonas: ZonaViva[]; fuera: Presente[]; entrar: (clave: string) => void}) {
  const peso = (z: ZonaViva) => (z.nivel === 'rojo' ? 0 : z.nivel === 'naranja' ? 1 : z.evento ? 2 : z.nivel ? 3 : 4);
  return (
    <div className="casa-lista">
      <h1 className="max-lg:hidden">{nombre}</h1>
      <p className="mt-1 mb-3 text-[0.875rem] text-tinta-2 max-lg:hidden">{resumen}</p>
      <ul className="divide-y divide-linea border-t border-linea">
        {[...zonas].sort((a, b) => peso(a) - peso(b)).map((z) => (
          <li key={z.clave}>
            <button type="button" className="casa-fila" onClick={() => entrar(z.clave)}>
              <span className="min-w-0 flex-1"><b>{z.nombre}</b><span>{z.evento ? `${z.evento.titulo}, ${z.evento.cuando}` : z.proximo ?? (z.capacidad ? `${z.lugar}, hasta ${z.capacidad} personas` : z.lugar)}</span></span>
              {z.nivel === 'naranja' || z.nivel === 'rojo' ? <Marca nivel={z.nivel} texto={z.dice} /> : z.evento || z.nivel ? <span className="pastilla bg-marca-suave text-marca-2">{z.dice}</span> : <span className="pastilla bg-suave text-tinta-2">{z.dice}</span>}
            </button>
          </li>
        ))}
      </ul>
      {fuera.length > 0 && <p className="mt-3 text-[0.8125rem] text-pretty text-tinta-2">También en turno, sin un lugar fijo: {fuera.map((x) => x.nombre.split(' ')[0]).join(', ')}.</p>}
    </div>
  );
}

const PUNTO: Record<Cosa['estado'], string> = {falta: 'bg-naranja', camino: 'bg-marca-boton', luego: 'bg-apagado', listo: 'bg-verde'};

/** Una zona por dentro: qué hay, qué falta y quién está. Lo que falta se encarga desde aquí mismo. */
export function Zona({z, elegida, elegir, ...comun}: {z: ZonaViva; elegida: string | null; elegir: (id: string | null) => void} & Comun) {
  const [pide, setPide] = useState(false);
  const [todo, setTodo] = useState(false);
  const [dicho, setDicho] = useState<string | null>(null);
  const origen = useMemo(() => `zona:${z.clave}:${Math.random().toString(36).slice(2, 10)}`, [z.clave, dicho]); // eslint-disable-line react-hooks/exhaustive-deps
  const alLograr = (t: string) => { setDicho(t); setPide(false); elegir(null); };
  const deTarea = (id: string) => z.asuntos.find((a) => a.tareaIds.includes(id));
  const sueltos = z.asuntos.filter((a) => !a.tareaIds.some((t) => z.cosas.some((c) => c.tareaId === t)));
  const abiertas = z.cosas.filter((c) => c.estado === 'falta' || c.estado === 'camino');
  const resto = z.cosas.filter((c) => c.estado === 'listo' || c.estado === 'luego');
  const filas = [...sueltos.map((a) => ({id: a.clave, a, c: null})), ...abiertas.map((c) => ({id: c.tareaId, a: deTarea(c.tareaId), c}))];
  // Lo que se tocó en el dibujo sube al principio: no hay que buscarlo.
  const orden = elegida ? [...filas.filter((f) => f.id === elegida), ...filas.filter((f) => f.id !== elegida)] : filas;
  const vistas = todo ? orden : orden.slice(0, EN_VISTA);
  const inicial = {areaId: z.areaId, detalle: z.areaId ? '' : `En ${z.nombre}.`, origen};
  if (pide) return (
    <div className="entra">
      <h2 className="mb-4 text-lg">Pedir algo en {z.nombre}</h2>
      <Orden id="zona" inicial={inicial} {...comun} alLograr={alLograr} alCerrar={() => setPide(false)} />
    </div>
  );
  return (
    <div className="entra">
      <h1 className="!text-[1.5rem]">{z.nombre}</h1>
      <p className="mt-1 text-[0.875rem] text-pretty text-tinta-2">{z.evento ? `${z.evento.titulo}, ${z.evento.cuando}. ${z.evento.cantidad} personas` : z.proximo ? `Sigue ${z.proximo}` : `${z.lugar}${z.capacidad ? `, hasta ${z.capacidad} personas` : ''}`}</p>
      {z.evento && z.evento.total > 0 && (
        <div className="mt-3 flex items-center gap-3"><span className="h-1.5 flex-1 overflow-hidden rounded-full bg-gris"><span className="block h-full rounded-full bg-marca-boton transition-[width] duration-500" style={{width: `${(z.evento.hechas / z.evento.total) * 100}%`}} /></span><span className="text-[0.8125rem] font-medium">{z.evento.hechas} de {z.evento.total} listo</span></div>
      )}
      {dicho && <p role="status" className="entra mt-3 flex items-start gap-2 rounded-lg bg-verde-suave px-3 py-2 text-sm font-medium text-verde-tinta"><CheckIcon size={16} weight="bold" className="mt-0.5 shrink-0" aria-hidden />{dicho}</p>}
      {z.cifras.length > 0 && <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-2">{z.cifras.map((c) => <div key={c.nombre} className="flex flex-col-reverse"><dt className="text-[0.8125rem] text-tinta-2">{c.nombre}</dt><dd className="text-lg leading-tight font-medium">{c.valor}</dd></div>)}</dl>}

      {vistas.length > 0 && (
        <ul className="mt-3 divide-y divide-linea border-y border-linea">
          {vistas.map(({id, a, c}) => {
            const abierta = elegida === id;
            if (abierta && a) return <Ficha key={id} a={a} primera dejar={() => elegir(null)} {...comun} alLograr={alLograr} />;
            return (
              <li key={id}>
                <button type="button" className="casa-fila" aria-expanded={abierta} onClick={() => elegir(abierta ? null : id)}>
                  <span className={`size-2 shrink-0 rounded-full ${c ? PUNTO[c.estado] : 'bg-naranja'}`} aria-hidden />
                  <span className="min-w-0 flex-1"><b>{c?.titulo ?? a!.titulo}</b><span><span className={c?.estado === 'falta' ? 'font-medium text-naranja-tinta' : ''}>{c?.dice ?? (a!.app ? `Lo avisa ${a!.app.nombre}` : 'Espera una decisión')}</span>{c?.para && `. Para ${c.para}`}</span></span>
                  <CaretDownIcon size={14} className={`shrink-0 text-tinta-3 transition-transform duration-150 ${abierta ? 'rotate-180' : ''}`} aria-hidden />
                </button>
                {abierta && c && <div className="entra pb-4"><Encargar ids={[c.tareaId]} area={c.areaClave} gente={comun.gente} actual={c.quien} alLograr={alLograr} /></div>}
              </li>
            );
          })}
        </ul>
      )}
      {orden.length > EN_VISTA && !todo && <button type="button" className="quieto mt-1 -ml-1.5" onClick={() => setTodo(true)}>Ver {orden.length - EN_VISTA} más</button>}
      {!vistas.length && <p className="mt-3 text-[0.9375rem]">{z.evento ? 'Todo lo de ahora está listo.' : 'No hay nada pendiente aquí.'}</p>}

      <button type="button" className="boton boton-marca boton-grande mt-4 w-full" onClick={() => { setDicho(null); setPide(true); }}><PlusIcon size={16} weight="bold" aria-hidden /> Pedir algo aquí</button>

      {(z.gente.length > 0 || resto.length > 0) && (
        <details className="group mt-2">
          <summary className="quieto -ml-1.5">Quién está y qué ya quedó<CaretDownIcon size={13} className="transition-transform duration-150 group-open:rotate-180" aria-hidden /></summary>
          {z.gente.length > 0 ? <ul className="grid gap-2 py-2">{z.gente.map((g) => <li key={g.id} className="flex items-center gap-2.5"><Avatar nombre={g.nombre} className="size-8 text-xs" /><span className="min-w-0 text-[0.875rem]"><b className="font-medium">{g.nombre}</b><span className="block text-[0.8125rem] text-tinta-2">{g.hace ?? 'Sin tarea en este momento'}</span></span></li>)}</ul> : null}
          {z.gente.length > 0 && <p className="pb-2 text-[0.8125rem] text-pretty text-tinta-2">Los ubico por la tarea que tienen o por su área, no por dónde caminan.</p>}
          {resto.length > 0 && <ul className="grid gap-1.5 border-t border-linea py-3 text-[0.875rem]">{resto.map((c) => <li key={c.tareaId} className="flex items-start gap-2.5"><span className={`mt-1.5 size-2 shrink-0 rounded-full ${PUNTO[c.estado]}`} aria-hidden /><span className="min-w-0">{c.titulo}<span className="text-tinta-2">. {c.dice}</span></span></li>)}</ul>}
        </details>
      )}
    </div>
  );
}
