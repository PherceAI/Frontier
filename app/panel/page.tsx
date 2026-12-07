import type {Metadata} from 'next';
import Link from 'next/link';
import {IconoArea} from '@/componentes/area.tsx';
import {Heroe} from '@/componentes/heroe.tsx';
import {Refrescar} from '@/componentes/refrescar.tsx';
import {Avatar, Encabezado, FilaEvento, Vacio} from '@/componentes/ui.tsx';
import {NotasTorre} from '@/componentes/vigia.tsx';
import {empresaActual, requerir} from '@/lib/auth/cookies.ts';
import {cuando, faltan, fechaLarga} from '@/lib/fechas.ts';
import {areasSinTurno, franjas, necesitanAyuda} from '@/nucleo/consultas.ts';
import {nivelOperacion} from '@/nucleo/semaforo.ts';
import {vigilar} from '@/nucleo/vigia.ts';
import {Responder} from './responder.tsx';

export const metadata: Metadata = {title: 'Hoy'};

export default async function Panel() {
  const ctx = await requerir('gerencia', 'dueno');
  const [e, ayuda, solas, lista, notas] = await Promise.all([empresaActual(), necesitanAyuda(ctx), areasSinTurno(ctx), franjas(ctx), vigilar(ctx)]);
  const zona = e.zonaHoraria;
  const v = e.vocabulario;
  const nivel = nivelOperacion(lista.map((f) => f.nivel));
  const n = ayuda.length;
  return (
    <>
      <Refrescar segundos={20} />
      <Encabezado titulo="Hoy" detalle={fechaLarga(ctx.ahora, zona)} />
      <Heroe nivel={nivel} operaciones={[v.operacion, v.operaciones]} lista={lista} ahora={ctx.ahora} zona={zona}
        frase={n ? `${n} ${n === 1 ? 'aviso espera' : 'avisos esperan'} tu respuesta` : nivel === 'verde' ? 'Todo fluye' : 'El equipo avanza sin trabas'}
        apoyo={n ? 'Responde y el área lo ve al instante.' : nivel === 'verde' ? 'No hay tareas atrasadas ni avisos abiertos.' : 'Hay tareas activas y nadie ha pedido ayuda.'} />

      {(n > 0 || solas.length > 0 || notas.length > 0) && (
        <div className="mt-9 grid items-start gap-9 xl:grid-cols-[minmax(0,1fr)_21rem] xl:gap-6">
          <section>
            <h2 className="mb-4 text-xl">Necesitan tu ayuda</h2>
            {n ? (
              <ul className="hoja divide-y divide-linea">
                {ayuda.map((a) => (
                  <li key={a.tareaId} className="flex gap-4 p-5">
                    <Avatar nombre={a.por} />
                    <div className="min-w-0 flex-1">
                      <p className="text-lg leading-snug font-semibold tracking-[-0.02em]">{a.motivo}</p>
                      <p className="mt-0.5 text-sm text-tinta-2">{a.por}, {a.area}. {a.titulo}{a.contada !== null && a.requerida ? ` (${a.contada} de ${a.requerida})` : ''}, {cuando(a.reportadoEn, ctx.ahora, zona)}</p>
                      <p className="mt-0.5 text-sm text-tinta-2"><Link className="enlace" href={`/panel/eventos/${a.operacionId}`}>{a.operacion}</Link> empieza {faltan(a.inicio, ctx.ahora)}</p>
                      <Responder id={a.tareaId} />
                    </div>
                  </li>
                ))}
              </ul>
            ) : <Vacio titulo="Nadie está trabado">Si alguien reporta un problema, aparece aquí al instante.</Vacio>}
          </section>
          <div className="grid gap-9">
            <NotasTorre notas={notas} />
            {solas.length > 0 && (
              <section>
                <h2 className="mb-4 text-xl">Sin nadie en turno</h2>
                <ul className="hoja divide-y divide-linea px-5">
                  {solas.map((s) => <li key={s.nombre} className="flex items-center justify-between gap-4 py-3"><span className="flex min-w-0 items-center gap-3 font-medium"><IconoArea clave={s.clave} /> {s.nombre}</span><span className="shrink-0 text-sm text-tinta-2">{s.pendientes} {s.pendientes === 1 ? 'tarea activa' : 'tareas activas'}</span></li>)}
                </ul>
              </section>
            )}
          </div>
        </div>
      )}

      <section className="mt-9">
        <h2 className="mb-4 text-xl">Agenda</h2>
        {lista.length
          ? <ul className="hoja divide-y divide-linea overflow-hidden">{lista.map((f) => <FilaEvento key={f.id} f={f} ahora={ctx.ahora} zona={zona} cantidad={v.cantidad} />)}</ul>
          : <Vacio titulo="Agenda libre"><Link className="enlace" href="/panel/nuevo">Crea la primera reserva</Link> y sus tareas se armarán solas al confirmarla.</Vacio>}
      </section>
    </>
  );
}
