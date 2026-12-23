import type {Metadata} from 'next';
import Link from 'next/link';
import {Revision} from '@/componentes/cuenta.tsx';
import {Avance, Cobro, Foco} from '@/componentes/mando/resumen.tsx';
import {Pases} from '@/componentes/pase.tsx';
import {pulso} from '@/lib/pulso.ts';
import {Refrescar} from '@/componentes/refrescar.tsx';
import {Vacio} from '@/componentes/ui.tsx';
import {NotasTorre} from '@/componentes/vigia.tsx';
import {empresaActual, requerir} from '@/lib/auth/cookies.ts';
import {dinero} from '@/lib/dinero.ts';
import {cuando, dia, saludo} from '@/lib/fechas.ts';
import {excepcionesPendientes, franjas, porCobrar} from '@/nucleo/consultas.ts';
import {etapaDe} from '@/nucleo/etapas.ts';
import {clasesDe} from '@/nucleo/reglas.ts';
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
  const clases = clasesDe(v);
  const confirmadas = lista.filter((f) => f.estado !== 'tentativa');

  return (
    <>
      <Refrescar segundos={30} />
      <header className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div>
          <h1 className="text-[1.75rem] font-medium tracking-[-0.03em]">{saludo(ctx.ahora, zona)}, {ctx.actor.nombre.split(' ')[0]}</h1>
          <p className="mt-0.5 max-w-[80ch] text-tinta-2">
            {p.riesgo ? <span className="font-medium text-rojo-tinta">{p.riesgo} {p.riesgo === 1 ? 'asunto en riesgo' : 'asuntos en riesgo'}. </span> : p.mal ? <span className="font-medium text-tinta">Tu equipo resuelve {p.mal} {p.mal === 1 ? 'asunto' : 'asuntos'}. </span> : null}
            {peor ? <><Link href={`/panel/eventos/${peor.id}`} className="enlace">{peor.motivo}</Link>, para «{peor.titulo}». {p.riesgo ? 'Queda poco tiempo.' : 'Todavía hay margen.'}</> : p.total ? 'Todo va a tiempo. Si algo cambia, te avisamos.' : 'Sin novedades.'}
          </p>
        </div>
        <Revision en={e.revisadaEn} ahora={ctx.ahora} />
      </header>
      {proximo && (
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-[minmax(0,1fr)_15rem_15rem]">
          <div className="grid grid-cols-1 max-lg:col-span-2"><Foco v={{...proximo, ...etapaDe(proximo, ctx.ahora)}} clase={clases.find((c) => c.clave === proximo.clase)} cantidad={v.cantidad} ahora={ctx.ahora} zona={zona} alSoltar={null} /></div>
          <Avance vuelos={confirmadas} />
          <Cobro vuelos={confirmadas} />
        </div>
      )}

      <div className="mt-6 grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_23rem]">
        <div className="grid min-w-0 gap-6">
          {excepciones.length > 0 && (
            <section>
              <h2 className="mb-3 text-base">Esperan tu decisión</h2>
              <ul className="grid gap-3">
                {excepciones.map((x) => (
                  <li key={x.id} className="hoja p-5">
                    <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
                      <p className="text-base font-semibold">¿Confirmar «{x.titulo}» sin anticipo?</p>
                      <p className="text-base font-semibold">{dinero(x.totalCentavos)}</p>
                    </div>
                    <p className="mt-2 max-w-[70ch]">{x.motivo}</p>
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
            <h2 className="mb-3 text-base">Quién debe</h2>
            <div className="hoja px-5 py-2">
              <ul className="divide-y divide-linea">
                {saldos.map((x) => (
                  <li key={x.id}>
                    <Link href={`/panel/eventos/${x.id}`} className="flex items-start justify-between gap-4 py-3 hover:[&_b]:underline">
                      <span className="flex min-w-0 gap-3">
                        <span><b className="block leading-snug font-medium">{x.titulo}</b><span className={`block text-[0.8125rem] ${x.fin < ctx.ahora ? 'font-medium text-rojo-tinta' : 'text-tinta-2'}`}>{x.fin < ctx.ahora ? `Terminó ${dia(x.fin, ctx.ahora, zona)} y falta cobrar` : `Termina ${dia(x.fin, ctx.ahora, zona)}`}</span></span>
                      </span>
                      <span className="font-medium">{dinero(x.saldoCentavos)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        )}
      </div>

      <section className="mt-8">
        <h2 className="mb-3 text-base">Reservas abiertas</h2>
        {lista.length ? <Pases lista={lista} ahora={ctx.ahora} zona={zona} cantidad={v.cantidad} clases={clases} /> : <Vacio titulo="Agenda libre">Lo que Gerencia reserve aparecerá aquí.</Vacio>}
      </section>
    </>
  );
}
