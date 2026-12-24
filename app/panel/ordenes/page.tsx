import type {Metadata} from 'next';
import {Encabezado} from '@/componentes/ui.tsx';
import {Vivo} from '@/componentes/vivo.tsx';
import {empresaActual, parteActual, requerir} from '@/lib/auth/cookies.ts';
import {encargosCerrados, rutinasDe} from '@/nucleo/encargos.ts';
import {rutinasDeEjemplo} from '@/rubros/index.ts';
import {Ordenes} from './ordenes.tsx';

export const metadata: Metadata = {title: 'Órdenes'};

export default async function PaginaOrdenes({searchParams}: {searchParams: Promise<{ver?: string}>}) {
  const ctx = await requerir('gerencia', 'dueno');
  const [{ver}, e, p, cerradas, rutinas] = await Promise.all([searchParams, empresaActual(), parteActual(), encargosCerrados(ctx), rutinasDe(ctx)]);
  const areas = p.areas.map(({id, clave, nombre}) => ({id, clave, nombre}));
  const enCurso = p.ordenes.filter((o) => o.luces[0] && o.luces[0].activaEn <= ctx.ahora);
  return (
    <>
      <Vivo segundos={8} />
      <Encabezado titulo="Órdenes" detalle={`${enCurso.length} en curso, ${rutinas.filter((r) => r.r.activa).length} rutinas`} />
      <Ordenes key={ver} ver={ver ?? null} areas={areas} gente={p.personas} zona={e.zonaHoraria} ahora={ctx.ahora} cerradas={cerradas} fotos={Object.fromEntries(p.asuntos.filter((a) => a.tipo === 'foto').map((a) => [a.tareaIds[0], a.fotos]))}
        abiertas={p.ordenes.filter((o) => o.luces[0]).map((o) => ({id: o.id, pide: o.cliente, luz: o.luces[0]}))}
        rutinas={rutinas.map(({r, area, areaClave, persona}) => ({...r, area, areaClave, persona}))}
        ejemplos={rutinasDeEjemplo(e.rubro).flatMap((x) => { const a = areas.find((y) => y.clave === x.area); return a ? [{...x, areaId: a.id}] : []; })} />
    </>
  );
}
