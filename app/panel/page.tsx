import type {Metadata} from 'next';
import Link from 'next/link';
import {Mando} from '@/componentes/mando/mando.tsx';
import {Refrescar} from '@/componentes/refrescar.tsx';
import {Vacio} from '@/componentes/ui.tsx';
import {empresaActual, requerir} from '@/lib/auth/cookies.ts';
import {mando} from '@/nucleo/mando.ts';

export const metadata: Metadata = {title: 'Eventos'};

export default async function Panel() {
  const ctx = await requerir('gerencia', 'dueno');
  const [e, m] = await Promise.all([empresaActual(), mando(ctx)]);
  return (
    <>
      <Refrescar segundos={15} />
      <Mando {...m} vocabulario={e.vocabulario} zona={e.zonaHoraria} ahora={ctx.ahora} revisadaEn={e.revisadaEn} />
      {!m.vuelos.length && <div className="mt-8"><Vacio titulo="Agenda libre"><Link className="enlace" href="/panel/nuevo">Crea la primera reserva</Link> y sus tareas se repartirán solas al confirmarla.</Vacio></div>}
    </>
  );
}
