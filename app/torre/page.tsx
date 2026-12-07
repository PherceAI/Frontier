import type {Metadata} from 'next';
import Link from 'next/link';
import {Cabina} from '@/componentes/cabina.tsx';
import {Revision} from '@/componentes/cuenta.tsx';
import {Luces} from '@/componentes/luces.tsx';
import {Pases} from '@/componentes/pase.tsx';
import {Proximo, pulso} from '@/componentes/proximo.tsx';
import {Refrescar} from '@/componentes/refrescar.tsx';
import {Vacio} from '@/componentes/ui.tsx';
import {NotasTorre} from '@/componentes/vigia.tsx';
import {empresaActual, requerir} from '@/lib/auth/cookies.ts';
import {dinero} from '@/lib/dinero.ts';
import {cuando, dia, saludo} from '@/lib/fechas.ts';
import {excepcionesPendientes, franjas, porCobrar} from '@/nucleo/consultas.ts';
import type {Nivel} from '@/nucleo/semaforo.ts';
import {vigilar} from '@/nucleo/vigia.ts';
import {Resolver} from './resolver.tsx';

export const metadata: Metadata = {title: 'Torre'};

/** El dueño ve tres colores: mientras Gerencia lo está resolviendo (naranja), para él es amarillo. */
const paraDueno = (n: Nivel): Nivel => (n === 'naranja' ? 'amarillo' : n);

export default async function Torre() {
  const ctx = await requerir('dueno');
  const [e, todas, excepciones, saldos, notas] = await Promise.all([empresaActual(), franjas(ctx), excepcionesPendientes(ctx), porCobrar(ctx), vigilar(ctx)]);
  const v = e.vocabulario;
  const zona = e.zonaHoraria;
  const lista = todas.map((f) => ({...f, nivel: paraDueno(f.nivel), areas: f.areas.map((a) => ({...a, nivel: paraDueno(a.nivel)})), luces: f.luces.map((l) => ({...l, nivel: paraDueno(l.nivel)}))}));
  const p = pulso(lista);
  const proximo = lista.find((f) => f.estado !== 'tentativa' && f.fin > ctx.ahora);
  const peor = lista.filter((f) => f.luces.some((l) => l.trabada && l.estado !== 'verificada')).sort((a, b) => Number(b.nivel === 'rojo') - Number(a.nivel === 'rojo'))[0];
  const total = saldos.reduce((s, x) => s + x.saldoCentavos, 0);

  return (
    <>
      <Refrescar segundos={30} />
      <Cabina className="p-5 sm:p-8 lg:p-10">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,29rem)] lg:gap-12">
          <div className="flex flex-col">
            <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-lg text-white/90">{saludo(ctx.ahora, zona)}, {ctx.actor.nombre.split(' ')[0]}</p><Revision en={e.revisadaEn} ahora={ctx.ahora} /></div>
            <h1 className="mt-6 max-w-[13ch] text-[2.75rem] leading-[0.98] tracking-[-0.04em] sm:text-[4rem] lg:mt-10">
              {p.riesgo ? `${p.riesgo} ${p.riesgo === 1 ? 'cosa en riesgo' : 'cosas en riesgo'}` : p.mal ? `Tu equipo resuelve ${p.mal} ${p.mal === 1 ? 'cosa' : 'cosas'}` : p.total ? 'Todo va a tiempo' : 'Todo tranquilo'}
            </h1>
            <p className="mt-4 max-w-[40ch] text-lg leading-snug text-white/90">
              {peor ? <><Link href={`/panel/eventos/${peor.id}`} className="font-semibold underline decoration-white/40 underline-offset-4 hover:decoration-white">{peor.motivo}</Link>, para «{peor.titulo}». {p.riesgo ? 'Queda poco tiempo.' : 'Todavía hay margen.'}</> : 'Nada necesita tu atención. Si algo cambia, te avisamos.'}
            </p>
            {p.total > 0 && (
              <div className="mt-8 lg:mt-auto lg:pt-10">
                <p className="mb-3 text-white/90"><b className="text-2xl tracking-[-0.03em] text-white">{p.bien} de {p.total}</b> tareas van a tiempo</p>
                <Luces luces={lista.flatMap((f) => f.luces)} className="gap-[7px]" />
              </div>
            )}
          </div>
          {proximo && <Proximo f={proximo} ahora={ctx.ahora} zona={zona} cantidad={v.cantidad} />}
        </div>
      </Cabina>

      <div className="mt-10 grid items-start gap-10 lg:mt-12 xl:grid-cols-[minmax(0,1fr)_25rem]">
        <div className="grid min-w-0 gap-10">
          {excepciones.length > 0 && (
            <section>
              <h2 className="mb-4 text-2xl tracking-[-0.03em]">Esperan tu decisión</h2>
              <ul className="grid gap-5">
                {excepciones.map((x) => (
                  <li key={x.id} className="hoja p-5 sm:p-7">
                    <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
                      <p className="max-w-[26ch] text-2xl leading-[1.15] font-semibold tracking-[-0.03em]">¿Confirmar «{x.titulo}» sin anticipo?</p>
                      <p className="text-2xl font-semibold tracking-[-0.03em]">{dinero(x.totalCentavos)}</p>
                    </div>
                    <p className="mt-3 max-w-[60ch] text-[1.0625rem]">{x.motivo}</p>
                    <p className="mt-1 text-sm text-tinta-2">{x.cliente}, <span>{cuando(x.inicio, ctx.ahora, zona)}</span>. Lo pide {x.por}. <Link className="enlace" href={`/panel/eventos/${x.operacionId}`}>Ver expediente</Link></p>
                    <Resolver id={x.id} />
                  </li>
                ))}
              </ul>
            </section>
          )}
          <NotasTorre notas={notas.map((x) => ({...x, nivel: paraDueno(x.nivel)}))} />
        </div>
        {saldos.length > 0 && (
          <section>
            <h2 className="mb-4 text-2xl tracking-[-0.03em]">Por cobrar</h2>
            <div className="hoja p-5 sm:p-6">
              <p className="text-[3.25rem] leading-none font-semibold tracking-[-0.04em] [font-stretch:85%]">{dinero(total)}</p>
              <div className="mt-5 flex h-3 gap-1" aria-hidden>{saldos.map((x, i) => <span key={x.id} className="rounded-full" style={{flex: x.saldoCentavos, background: ['#1a4ae0', '#6f97ff', '#b3c7ff', '#d5e0fb'][Math.min(i, 3)]}} />)}</div>
              <ul className="mt-3 divide-y divide-linea">
                {saldos.map((x, i) => (
                  <li key={x.id}>
                    <Link href={`/panel/eventos/${x.id}`} className="flex items-start justify-between gap-4 py-3.5 hover:[&_b]:underline">
                      <span className="flex min-w-0 gap-3">
                        <span className="mt-1.5 size-2.5 shrink-0 rounded-full" style={{background: ['#1a4ae0', '#6f97ff', '#b3c7ff', '#d5e0fb'][Math.min(i, 3)]}} aria-hidden />
                        <span><b className="block leading-snug">{x.titulo}</b><span className={`block text-sm ${x.fin < ctx.ahora ? 'font-medium text-rojo-tinta' : 'text-tinta-2'}`}>{x.fin < ctx.ahora ? `Terminó ${dia(x.fin, ctx.ahora, zona)} y falta cobrar` : `Termina ${dia(x.fin, ctx.ahora, zona)}`}</span></span>
                      </span>
                      <span className="font-semibold">{dinero(x.saldoCentavos)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        )}
      </div>

      <section className="mt-12">
        <h2 className="mb-4 text-2xl tracking-[-0.03em]">{v.operaciones} que vienen</h2>
        {lista.length ? <Pases lista={lista} ahora={ctx.ahora} zona={zona} cantidad={v.cantidad} /> : <Vacio titulo="Agenda libre">Lo que Gerencia reserve aparecerá aquí.</Vacio>}
      </section>
    </>
  );
}
