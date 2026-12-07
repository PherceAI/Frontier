import type {Metadata} from 'next';
import Link from 'next/link';
import {Refrescar} from '@/componentes/refrescar.tsx';
import {Franja, Vacio} from '@/componentes/ui.tsx';
import {empresaActual, requerir} from '@/lib/auth/cookies.ts';
import {cuando, faltan} from '@/lib/fechas.ts';
import {areasSinTurno, franjas, necesitanAyuda} from '@/nucleo/consultas.ts';
import {Responder} from './responder.tsx';

export const metadata: Metadata = {title: 'Hoy'};

export default async function Panel() {
  const ctx = await requerir('gerencia', 'dueno');
  const [e, ayuda, solas, lista] = await Promise.all([empresaActual(), necesitanAyuda(ctx), areasSinTurno(ctx), franjas(ctx)]);
  return (
    <>
      <Refrescar segundos={20} />
      <section>
        <h1 className="mb-3 text-xl">Necesitan tu ayuda</h1>
        {ayuda.length ? (
          <ul className="grid gap-3 lg:grid-cols-2">
            {ayuda.map((a) => (
              <li key={a.tareaId} className="hoja p-5">
                <p className="text-lg leading-snug font-bold">{a.motivo}</p>
                <p className="mt-1">
                  <Link className="enlace" href={`/panel/eventos/${a.operacionId}`}>{a.operacion}</Link>, {faltan(a.inicio, ctx.ahora)}
                </p>
                <p className="mt-1 text-sm text-tinta-2">
                  {a.area}: {a.titulo}{a.contada !== null && a.requerida ? ` (${a.contada} de ${a.requerida})` : ''}. Avisó {a.por}, {cuando(a.reportadoEn, ctx.ahora, e.zonaHoraria)}.
                </p>
                <Responder id={a.tareaId} />
              </li>
            ))}
          </ul>
        ) : <Vacio titulo="Nadie está trabado">Si alguien reporta un problema, aparece aquí al instante.</Vacio>}
      </section>

      {solas.length > 0 && (
        <p className="mt-4 rounded-md bg-amarillo-suave px-4 py-3 text-amarillo-tinta">
          <b>Sin nadie en turno:</b> {solas.map((s) => `${s.nombre} (${s.pendientes} ${s.pendientes === 1 ? 'tarea activa' : 'tareas activas'})`).join(', ')}.
        </p>
      )}

      <section className="mt-9">
        <h2 className="mb-3 text-xl">Agenda</h2>
        {lista.length
          ? <ul className="grid gap-2">{lista.map((f) => <Franja key={f.id} f={f} ahora={ctx.ahora} zona={e.zonaHoraria} cantidad={e.vocabulario.cantidad} href={`/panel/eventos/${f.id}`} />)}</ul>
          : <Vacio titulo="No hay nada agendado"><Link className="enlace" href="/panel/nuevo">Crea la primera reserva</Link> y sus tareas se armarán solas al confirmarla.</Vacio>}
      </section>
    </>
  );
}
