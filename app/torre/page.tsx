import type {Metadata} from 'next';
import Link from 'next/link';
import {Heroe} from '@/componentes/heroe.tsx';
import {Refrescar} from '@/componentes/refrescar.tsx';
import {Encabezado, FilaEvento, Vacio} from '@/componentes/ui.tsx';
import {NotasTorre} from '@/componentes/vigia.tsx';
import {empresaActual, requerir} from '@/lib/auth/cookies.ts';
import {dinero} from '@/lib/dinero.ts';
import {cuando, dia, fechaLarga, saludo} from '@/lib/fechas.ts';
import {excepcionesPendientes, franjas, porCobrar} from '@/nucleo/consultas.ts';
import {nivelOperacion, NIVELES, type Nivel} from '@/nucleo/semaforo.ts';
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
  const lista = todas
    .map((f) => ({...f, nivel: paraDueno(f.nivel), areas: f.areas.map((a) => ({...a, nivel: paraDueno(a.nivel)}))}))
    .sort((a, b) => NIVELES.indexOf(b.nivel) - NIVELES.indexOf(a.nivel) || a.inicio.getTime() - b.inicio.getTime());
  const nivel = nivelOperacion(lista.map((f) => f.nivel));
  const n = lista.filter((f) => f.nivel === nivel).length;
  const cuantos = `${n} ${(n === 1 ? v.operacion : v.operaciones).toLowerCase()}`;

  return (
    <>
      <Refrescar segundos={30} />
      <Encabezado titulo={`${saludo(ctx.ahora, zona)}, ${ctx.actor.nombre.split(' ')[0]}`} detalle={fechaLarga(ctx.ahora, zona)} />
      <Heroe nivel={nivel} operaciones={[v.operacion, v.operaciones]} lista={lista} ahora={ctx.ahora} zona={zona}
        frase={nivel === 'rojo' ? `${cuantos} en riesgo` : nivel === 'amarillo' ? `${cuantos} con pendientes` : 'Todo fluye'}
        apoyo={nivel === 'rojo' ? 'Hay algo sin resolver y queda poco tiempo.' : nivel === 'amarillo' ? 'Tu equipo está en eso y todavía hay margen.' : 'Nada necesita tu atención. Si algo cambia, lo verás aquí.'} />

      <div className="mt-9 grid items-start gap-9 xl:grid-cols-[minmax(0,1fr)_21rem] xl:grid-rows-[auto_1fr] xl:gap-x-6">
        <NotasTorre className="xl:col-start-1" notas={notas.map((x) => ({...x, nivel: paraDueno(x.nivel)}))} />

        <div className="grid gap-9 empty:hidden md:grid-cols-2 md:gap-6 xl:col-start-2 xl:row-span-2 xl:row-start-1 xl:grid-cols-1 xl:gap-9">
          {excepciones.length > 0 && (
            <section>
              <h2 className="mb-4 text-xl">Esperan tu decisión</h2>
              <ul className="grid gap-3">
                {excepciones.map((x) => (
                  <li key={x.id} className="hoja p-5">
                    <p className="text-sm text-tinta-2">Confirmar sin anticipo</p>
                    <Link href={`/panel/eventos/${x.operacionId}`} className="mt-0.5 block text-lg leading-snug font-semibold tracking-[-0.02em] hover:underline">{x.titulo}</Link>
                    <p className="mt-2">{x.motivo}</p>
                    <p className="mt-2 text-sm text-tinta-2">{x.cliente}, {dinero(x.totalCentavos)}. <span className="inline-block first-letter:uppercase">{cuando(x.inicio, ctx.ahora, zona)}</span>. Lo pide {x.por}.</p>
                    <Resolver id={x.id} />
                  </li>
                ))}
              </ul>
            </section>
          )}
          {saldos.length > 0 && (
            <section>
              <h2 className="mb-4 text-xl">Por cobrar</h2>
              <div className="hoja p-5">
                <p className="text-[2rem] leading-none font-semibold tracking-[-0.04em]">{dinero(saldos.reduce((s, x) => s + x.saldoCentavos, 0))}</p>
                <ul className="mt-5 divide-y divide-linea border-t border-linea">
                  {saldos.map((x) => (
                    <li key={x.id}>
                      <Link href={`/panel/eventos/${x.id}`} className="flex items-baseline justify-between gap-4 py-3 hover:[&_b]:underline">
                        <span className="min-w-0">
                          <b className="block text-sm">{x.titulo}</b>
                          <span className={`block text-sm ${x.fin < ctx.ahora ? 'font-medium text-rojo-tinta' : 'text-tinta-2'}`}>{x.fin < ctx.ahora ? `Terminó ${dia(x.fin, ctx.ahora, zona)} y falta cobrar` : `Termina ${dia(x.fin, ctx.ahora, zona)}`}</span>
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

        <section className="xl:col-start-1">
          <h2 className="mb-4 text-xl">Agenda</h2>
          {lista.length
            ? <ul className="hoja divide-y divide-linea overflow-hidden">{lista.map((f) => <FilaEvento key={f.id} f={f} ahora={ctx.ahora} zona={zona} cantidad={v.cantidad} />)}</ul>
            : <Vacio titulo="Agenda libre">Lo que Gerencia reserve aparecerá aquí.</Vacio>}
        </section>
      </div>
    </>
  );
}
