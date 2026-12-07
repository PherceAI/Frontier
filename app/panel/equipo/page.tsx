import type {Metadata} from 'next';
import {Refrescar} from '@/componentes/refrescar.tsx';
import {Encabezado} from '@/componentes/ui.tsx';
import {empresaActual, requerir} from '@/lib/auth/cookies.ts';
import {catalogo, equipo} from '@/nucleo/consultas.ts';
import {Equipo} from './equipo.tsx';

export const metadata: Metadata = {title: 'Equipo'};

export default async function PaginaEquipo() {
  const ctx = await requerir('gerencia', 'dueno');
  const [e, gente, {areas}] = await Promise.all([empresaActual(), equipo(ctx), catalogo(ctx)]);
  return (
    <>
      <Refrescar segundos={60} />
      <Encabezado titulo="Equipo" detalle={`${gente.filter((g) => g.enTurno).length} en turno de ${gente.filter((g) => g.activo).length}`} />
      <Equipo codigo={e.codigo} gente={gente} areas={areas.map(({id, clave, nombre}) => ({id, clave, nombre}))} />
    </>
  );
}
