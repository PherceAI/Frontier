import type {Metadata} from 'next';
import Link from 'next/link';
import {IconoArea} from '@/componentes/area.tsx';
import {Cabina} from '@/componentes/cabina.tsx';
import {Revision} from '@/componentes/cuenta.tsx';
import {Linea} from '@/componentes/linea.tsx';
import {Luces} from '@/componentes/luces.tsx';
import {Pases} from '@/componentes/pase.tsx';
import {Proximo, pulso} from '@/componentes/proximo.tsx';
import {Refrescar} from '@/componentes/refrescar.tsx';
import {Avatar, Vacio} from '@/componentes/ui.tsx';
import {NotasTorre} from '@/componentes/vigia.tsx';
import {empresaActual, requerir} from '@/lib/auth/cookies.ts';
import {cuando, faltan, fechaLarga} from '@/lib/fechas.ts';
import {areasAhora, franjas, necesitanAyuda} from '@/nucleo/consultas.ts';
import {vigilar} from '@/nucleo/vigia.ts';
import {Responder} from './responder.tsx';

export const metadata: Metadata = {title: 'Hoy'};

export default async function Panel() {
  const ctx = await requerir('gerencia', 'dueno');
  const [e, ayuda, lista, notas] = await Promise.all([empresaActual(), necesitanAyuda(ctx), franjas(ctx), vigilar(ctx, false)]);
  const areas = await areasAhora(ctx, lista);
  const zona = e.zonaHoraria;
  const v = e.vocabulario;
  const n = ayuda.length;
  const p = pulso(lista);
  const tarde = p.mal - n;
  const proximo = lista.find((f) => f.estado !== 'tentativa' && f.fin > ctx.ahora);
  return (
    <>
      <Refrescar segundos={20} />
      <Cabina className="p-5 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-white/90 first-letter:uppercase">{fechaLarga(ctx.ahora, zona)}</p><Revision en={e.revisadaEn} ahora={ctx.ahora} /></div>
        <div className="mt-6 flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
          <h1 className="max-w-[16ch] text-[2.5rem] leading-none tracking-[-0.04em] sm:text-[3.25rem]">{n ? `${n} ${n === 1 ? 'persona espera' : 'avisos esperan'} tu respuesta` : tarde > 0 ? `${tarde} ${tarde === 1 ? 'tarea se pasó' : 'tareas se pasaron'} de hora` : p.total ? 'Todo va a tiempo' : 'Todo tranquilo'}</h1>
          {p.total > 0 && <p className="text-white/90"><b className="text-2xl tracking-[-0.03em] text-white">{p.bien} de {p.total}</b> tareas a tiempo</p>}
        </div>
        <div className="hidden lg:block"><Linea lista={lista} ahora={ctx.ahora} zona={zona} /></div>
        {proximo && <Proximo f={proximo} ahora={ctx.ahora} zona={zona} cantidad={v.cantidad} className="mt-7 lg:hidden" />}
      </Cabina>

      <div className="mt-10 grid items-start gap-10 lg:mt-12 xl:grid-cols-[minmax(0,1fr)_25rem]">
        <div className="grid min-w-0 gap-10">
          <section>
            <h2 className="mb-4 text-2xl tracking-[-0.03em]">Para destrabar</h2>
            {n ? (
              <ul className="grid gap-5">
                {ayuda.map((a) => (
                  <li key={a.tareaId} className="hoja p-5 sm:p-7">
                    <div className="flex items-start gap-4">
                      <span className="relative"><Avatar nombre={a.por} className="size-14 text-lg" /><span className="absolute -right-2.5 -bottom-2.5 rounded-[32%] ring-[3px] ring-papel"><IconoArea clave={a.areaClave} className="size-6" tamano={13} /></span></span>
                      <div className="min-w-0 flex-1">
                        <p className="text-2xl leading-tight font-semibold tracking-[-0.03em]">{a.motivo}</p>
                        <p className="mt-1 text-tinta-2">{a.por} en {a.area}, {cuando(a.reportadoEn, ctx.ahora, zona)}. {a.titulo}{a.contada !== null && a.requerida ? `: hay ${a.contada} de ${a.requerida}` : ''}.</p>
                        <p className="mt-0.5 text-tinta-2"><Link className="enlace" href={`/panel/eventos/${a.operacionId}`}>{a.operacion}</Link> {a.inicio > ctx.ahora ? `empieza ${faltan(a.inicio, ctx.ahora)}` : 'ya empezó'}.</p>
                      </div>
                    </div>
                    <Responder id={a.tareaId} faltante={a.contada !== null && a.requerida ? a.requerida - a.contada : null} />
                  </li>
                ))}
              </ul>
            ) : <Vacio titulo="Nadie está trabado">Si alguien pide ayuda, aparece aquí y te llega un aviso.</Vacio>}
          </section>
          <NotasTorre notas={notas} />
        </div>
        <section>
          <h2 className="mb-4 text-2xl tracking-[-0.03em]">Tu equipo ahora</h2>
          <ul className="hoja divide-y divide-linea px-5">
            {areas.map((a) => (
              <li key={a.clave} className="flex items-center gap-3.5 py-3.5">
                <IconoArea clave={a.clave} className="size-11" tamano={23} />
                <div className="min-w-0 flex-1">
                  <p className="leading-snug font-semibold">{a.nombre}</p>
                  <p className={`text-sm ${a.luces.length && !a.enTurno.length ? 'font-medium text-naranja-tinta' : 'text-tinta-2'}`}>{a.enTurno.length ? `${a.enTurno.map((x) => x.split(' ')[0]).join(', ')} en turno` : 'Nadie en turno'}</p>
                  {a.luces.length > 0 && <Luces luces={a.luces} className="mt-2" />}
                </div>
                <span className="flex -space-x-2">{a.enTurno.slice(0, 3).map((x) => <Avatar key={x} nombre={x} className="size-8 text-xs ring-2 ring-papel" />)}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="mt-12">
        <h2 className="mb-4 text-2xl tracking-[-0.03em]">{v.operaciones} que vienen</h2>
        {lista.length ? <Pases lista={lista} ahora={ctx.ahora} zona={zona} cantidad={v.cantidad} /> : <Vacio titulo="Agenda libre"><Link className="enlace" href="/panel/nuevo">Crea la primera reserva</Link> y sus tareas se armarán solas al confirmarla.</Vacio>}
      </section>
    </>
  );
}
