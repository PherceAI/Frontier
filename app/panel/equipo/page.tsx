import type {Metadata} from 'next';
import {Refrescar} from '@/componentes/refrescar.tsx';
import {Encabezado} from '@/componentes/ui.tsx';
import {empresaActual, requerir} from '@/lib/auth/cookies.ts';
import {nombreCentral, urlCentral} from '@/lib/central.ts';
import {IconoArea} from '@/componentes/area.tsx';
import {Barra} from '@/componentes/medidor.tsx';
import {catalogo, cumplimiento, equipo} from '@/nucleo/consultas.ts';
import {Equipo} from './equipo.tsx';

export const metadata: Metadata = {title: 'Equipo'};

export default async function PaginaEquipo() {
  const ctx = await requerir('gerencia', 'dueno');
  const [e, gente, {areas}, c] = await Promise.all([empresaActual(), equipo(ctx), catalogo(ctx), cumplimiento(ctx)]);
  const cubiertas = new Set(gente.filter((g) => g.activo).flatMap((g) => g.areas));
  const solas = areas.filter((a) => !cubiertas.has(a.nombre));
  const conTrabajo = c.areas.filter((a) => a.hechas || a.atrasadas);
  return (
    <>
      <Refrescar segundos={60} />
      <Encabezado titulo="Equipo" detalle={`${gente.filter((g) => g.enTurno).length} en turno de ${gente.filter((g) => g.activo).length}`} />
      {conTrabajo.length > 0 && (
        <section className="hoja mb-5 p-5">
          <h2 className="text-base">Cumplido a tiempo, últimos 30 días</h2>
          <ul className="mt-4 grid gap-x-8 gap-y-4 sm:grid-cols-2 xl:grid-cols-4">
            {conTrabajo.map((a) => (
              <li key={a.clave} className="flex items-center gap-3">
                <IconoArea clave={a.clave} />
                <div className="min-w-0 flex-1">
                  <p className="flex items-baseline justify-between gap-2"><span className="truncate font-medium">{a.nombre}</span><span className="shrink-0 text-[0.8125rem] text-tinta-2">{a.aTiempo} de {a.hechas + a.atrasadas}</span></p>
                  <Barra parte={a.aTiempo / (a.hechas + a.atrasadas)} className="mt-1.5 h-2.5" />
                  {a.atrasadas > 0 && <p className="mt-1 text-[0.8125rem] font-medium text-naranja-tinta">{a.atrasadas} {a.atrasadas === 1 ? 'atrasada' : 'atrasadas'} ahora</p>}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      <Equipo central={urlCentral ? {url: urlCentral, nombre: nombreCentral} : null} solas={solas.map((a) => a.nombre)} codigo={e.codigo} gente={gente.map((g) => ({...g, ...(c.personas.get(g.id) ?? {hechas: 0, aTiempo: 0})}))} areas={areas.map(({id, clave, nombre}) => ({id, clave, nombre}))} />
    </>
  );
}
