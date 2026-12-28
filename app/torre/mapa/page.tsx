import type {Metadata} from 'next';
import {redirect} from 'next/navigation';
import {Casa} from '@/componentes/mapa/casa.tsx';
import {Vivo} from '@/componentes/vivo.tsx';
import {empresaActual, parteActual, requerir} from '@/lib/auth/cookies.ts';
import {planoDeLaCasa} from '@/lib/plano.ts';
import {casa} from '@/nucleo/mapa.ts';
import {mapaDe} from '@/rubros/index.ts';

export const metadata: Metadata = {title: 'La casa por dentro'};

/** La parte operativa de la Torre: el edificio con sus zonas, movido por lo que la gente va terminando. */
export default async function Mapa() {
  const ctx = await requerir('gerencia', 'dueno');
  const plano = planoDeLaCasa();
  if (!plano.length) redirect('/torre');
  const [e, p] = await Promise.all([empresaActual(), parteActual()]);
  const {zonas, fuera} = await casa(ctx, p, plano, mapaDe(e.rubro));
  return (
    <>
      <Vivo />
      <Casa nombre={e.nombre} zonas={zonas} fuera={fuera} gente={p.personas} areas={p.areas.map(({id, clave, nombre}) => ({id, clave, nombre}))} zona={p.zona} ahora={p.ahora} />
    </>
  );
}
