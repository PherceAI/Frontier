'use client';

import Link from 'next/link';
import {useRef, useState} from 'react';
import type {Mando as Datos} from '@/nucleo/mando.ts';
import {clasesDe, type Vocabulario} from '@/nucleo/reglas.ts';
import {Actividad} from '../actividad.tsx';
import {Revision} from '../cuenta.tsx';
import {CaretLeftIcon, CaretRightIcon, PlusIcon, UsersThreeIcon} from '../iconos.ts';
import {luzDe} from '../luces.tsx';
import {Avatar} from '../ui.tsx';
import {DentroDeArea, DentroDeVuelo, Pendientes, pendientesDe} from './lado.tsx';
import {Mapa} from './mapa.tsx';
import {Pista} from './pista.tsx';
import {Avance, Cobro, Foco} from './resumen.tsx';

interface Props extends Datos {
  vocabulario: Vocabulario;
  zona: string;
  ahora: Date;
  revisadaEn: Date | null;
}

/** El puesto de mando: lo próximo al frente, los días que vienen, cada área trabajando y a un lado lo que hay que decidir. */
export function Mando({vuelos, areas, ayuda, actividad, gente, vocabulario, zona, ahora, revisadaEn}: Props) {
  const [vueloId, setVuelo] = useState<string | null>(null);
  const [area, setArea] = useState<string | null>(null);
  const [abierto, setAbierto] = useState<string | null | undefined>(undefined);
  const [desde, setDesde] = useState(0);
  const lado = useRef<HTMLDivElement>(null);
  const clases = clasesDe(vocabulario);
  // Si lo elegido desapareció al refrescar (se cerró o se canceló), se vuelve a ver todo.
  const vuelo = vuelos.find((v) => v.id === vueloId) ?? null;
  const clase = clases.find((c) => c.clave === vuelo?.clase);

  // Con todo a la vista, cada área muestra lo que toca ahora; con un evento elegido, todo lo de ese evento.
  const lucesDe = (clave: string) => (vuelo ? vuelo.luces : vuelos.flatMap((v) => v.luces)).filter((l) => l.areaClave === clave && (vuelo || l.activaEn <= ahora || l.estado === 'reconfirmar') && (vuelo || l.estado !== 'verificada'));
  const luego = (clave: string) => vuelos.flatMap((v) => v.luces).filter((l) => l.areaClave === clave && l.estado !== 'verificada' && l.activaEn > ahora);
  const celdas = areas.map((a) => {
    const suyas = lucesDe(a.clave);
    return {...a, luces: suyas.length || vuelo ? suyas : luego(a.clave).slice(0, 1), marcas: vuelo ? suyas : vuelos.flatMap((v) => v.luces).filter((l) => l.areaClave === a.clave), ajeno: Boolean(vuelo) && !suyas.length};
  });
  const pendientes = pendientesDe(vuelos);
  const elegida = areas.find((a) => a.clave === area);
  const mal = new Set(pendientes.map((p) => p.areaClave)).size;
  const activas = celdas.filter((c) => c.luces.some((l) => luzDe(l) === 'activa')).length;

  /** En una sola columna el detalle queda lejos de lo que se tocó: se lleva a la persona hasta ahí. */
  const mostrar = (que: 'detalle' | 'foco') => requestAnimationFrame(() => {
    if (window.innerWidth >= 1280) return;
    const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    if (que === 'foco') window.scrollTo({top: 0, behavior}); else lado.current?.scrollIntoView({behavior, block: 'start'});
  });
  const elegirArea = (clave: string) => { setArea(area === clave ? null : clave); if (area !== clave) mostrar('detalle'); };
  const elegirVuelo = (id: string) => { setVuelo(vueloId === id ? null : id); setArea(null); if (vueloId !== id) mostrar('foco'); };

  // Sin nada elegido, el foco va a lo próximo que ya está confirmado.
  const proximo = vuelos.find((v) => v.etapa !== 'apartado' && v.fin > ahora) ?? vuelos[0];
  const foco = vuelo ?? proximo;
  const confirmados = vuelos.filter((v) => v.etapa !== 'apartado');
  const turno = [...new Set(areas.flatMap((a) => a.enTurno))];

  return (
    <div data-ancho>
      <header className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div>
          <h1 className="text-[1.75rem] font-medium tracking-[-0.03em]">{vocabulario.operaciones}</h1>
          <p className="mt-0.5 text-tinta-2">{mal ? <><span className="font-medium text-naranja-tinta">{mal} {mal === 1 ? 'área' : 'áreas'}</span> {mal === 1 ? 'necesita' : 'necesitan'} tu atención</> : activas ? 'Todo va a tiempo' : 'Sin novedades'}</p>
        </div>
        <Revision en={revisadaEn} ahora={ahora} />
        <Link href="/panel/nuevo" className="boton w-full lg:hidden"><PlusIcon size={16} weight="bold" aria-hidden /> Crear reserva</Link>
      </header>

      {/* En una columna, lo que hay que decidir va justo después de lo próximo. */}
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_23rem]">
        <div className="contents xl:grid xl:grid-cols-1 xl:gap-4">
          {foco && (
            <div key={vueloId} className="entra grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-[minmax(0,1fr)_14rem_14rem] max-xl:order-1">
              <div className="grid grid-cols-1 max-lg:col-span-2"><Foco v={foco} clase={clases.find((c) => c.clave === foco.clase)} cantidad={vocabulario.cantidad} ahora={ahora} zona={zona} alSoltar={vuelo ? () => { setVuelo(null); setArea(null); } : null} /></div>
              <Avance vuelos={vuelo ? [vuelo] : confirmados} />
              <Cobro vuelos={vuelo ? [vuelo] : confirmados} />
            </div>
          )}

          {vuelos.length > 0 && (
            <section className="hoja p-5 pt-4 max-xl:order-3">
              <div className="mb-2 flex min-h-9 items-center justify-between">
                <h2 className="text-base">Próximos días</h2>
                <span className="-mr-2 hidden md:flex">
                  <button type="button" onClick={() => setDesde(Math.max(0, desde - 7))} disabled={desde <= 0} aria-label="Días anteriores" className="boton boton-icono disabled:!bg-transparent disabled:opacity-40"><CaretLeftIcon size={16} /></button>
                  <button type="button" onClick={() => setDesde(desde + 7)} aria-label="Días siguientes" className="boton boton-icono"><CaretRightIcon size={16} /></button>
                </span>
              </div>
              <Pista vuelos={vuelos} clases={clases} ahora={ahora} zona={zona} desde={desde} elegido={vueloId} alElegir={elegirVuelo} />
            </section>
          )}

          <Mapa celdas={celdas} elegida={area} alElegir={elegirArea} className="max-xl:order-4">
            <Link href="/panel/equipo" className="celda flex h-[6.75rem] flex-col p-3.5">
              <span className="flex items-center gap-2.5">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-bosque text-white" aria-hidden><UsersThreeIcon size={19} /></span>
                <span><span className="block leading-tight font-medium">Equipo</span><span className="mt-0.5 block text-[0.8125rem] leading-tight text-tinta-2">{turno.length} en turno</span></span>
              </span>
              <span className="mt-auto flex h-7 -space-x-1.5" aria-hidden>{turno.slice(0, 6).map((n) => <Avatar key={n} nombre={n} className="size-7 border-2 border-papel text-[0.6875rem]" />)}</span>
            </Link>
          </Mapa>
        </div>

        <aside className="contents xl:grid xl:min-w-0 xl:grid-cols-1 xl:gap-4">
          <div ref={lado} key={`${vueloId}:${area}`} aria-live="polite" className="entra min-w-0 scroll-mt-20 max-xl:order-2">
            {elegida ? <DentroDeArea {...elegida} luces={vuelo ? lucesDe(elegida.clave) : [...lucesDe(elegida.clave), ...luego(elegida.clave)]} vuelos={vuelos} gente={gente} ahora={ahora} zona={zona} alCerrar={() => setArea(null)} />
              : vuelo ? <DentroDeVuelo v={vuelo} clase={clase} cantidad={vocabulario.cantidad} ahora={ahora} zona={zona} alElegirArea={elegirArea} />
              : <Pendientes lista={pendientes} vuelos={vuelos} ayuda={ayuda} gente={gente} ahora={ahora} abierto={abierto === undefined ? pendientes[0]?.id ?? null : abierto} abrir={(p) => setAbierto((abierto === undefined ? pendientes[0]?.id : abierto) === p.id ? null : p.id)} />}
          </div>
          {!vuelo && !elegida && <div className="min-w-0 max-xl:order-5"><Actividad lista={actividad} ahora={ahora} /></div>}
        </aside>
      </div>
    </div>
  );
}
