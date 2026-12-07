import type {Metadata} from 'next';
import Link from 'next/link';
import {Refrescar} from '@/componentes/refrescar.tsx';
import {Salir} from '@/componentes/salir.tsx';
import {Franja, NIVEL, Vacio} from '@/componentes/ui.tsx';
import {empresaActual, requerir} from '@/lib/auth/cookies.ts';
import {dinero} from '@/lib/dinero.ts';
import {cuando, dia} from '@/lib/fechas.ts';
import {excepcionesPendientes, franjas, porCobrar} from '@/nucleo/consultas.ts';
import {nivelOperacion, NIVELES, type Nivel} from '@/nucleo/semaforo.ts';
import {Resolver} from './resolver.tsx';

export const metadata: Metadata = {title: 'Torre'};

/** El dueño ve tres colores: mientras Gerencia lo está resolviendo (naranja), para él es amarillo. */
const paraDueno = (n: Nivel): Nivel => (n === 'naranja' ? 'amarillo' : n);

export default async function Torre() {
  const ctx = await requerir('dueno');
  const [e, todas, excepciones, saldos] = await Promise.all([empresaActual(), franjas(ctx), excepcionesPendientes(ctx), porCobrar(ctx)]);
  const v = e.vocabulario;
  const lista = todas
    .map((f) => ({...f, nivel: paraDueno(f.nivel), areas: f.areas.map((a) => ({...a, nivel: paraDueno(a.nivel)}))}))
    .sort((a, b) => NIVELES.indexOf(b.nivel) - NIVELES.indexOf(a.nivel) || a.inicio.getTime() - b.inicio.getTime());
  const nivel = nivelOperacion(lista.map((f) => f.nivel));
  const n = lista.filter((f) => f.nivel === nivel).length;
  const cuantos = `${n} ${(n === 1 ? v.operacion : v.operaciones).toLowerCase()}`;
  const frase = nivel === 'rojo' ? `${cuantos} en riesgo` : nivel === 'amarillo' ? `${cuantos} con pendientes` : 'Todo en orden';
  const apoyo = nivel === 'rojo' ? 'Hay algo sin resolver y queda poco tiempo.' : nivel === 'amarillo' ? 'El equipo está en eso y todavía hay margen.' : 'No hay nada que necesite tu atención.';
  const {Icono, celda} = NIVEL[nivel];

  return (
    <>
      <Refrescar segundos={30} />
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 pt-3">
        <p className="font-bold">{e.nombre}</p>
        <div className="flex items-center">
          <Link href="/panel" className="flex min-h-11 items-center rounded-md px-3 text-sm text-tinta-2 hover:bg-[#e3e9ef]">Ver operación</Link>
          <Salir />
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 pt-4 pb-16">
        <div className={`flex items-center gap-4 rounded-lg px-5 py-5 ${celda}`}>
          <Icono size={36} strokeWidth={2.25} className="shrink-0" aria-hidden />
          <div>
            <h1 className="text-2xl">{frase}</h1>
            <p>{apoyo}</p>
          </div>
        </div>

        {excepciones.length > 0 && (
          <section className="mt-8">
            <h2 className="mb-3 text-lg">Esperan tu decisión</h2>
            <ul className="hoja divide-y divide-linea">
              {excepciones.map((x) => (
                <li key={x.id} className="gap-6 px-5 py-4 sm:flex sm:items-center sm:justify-between">
                  <div className="mb-3 sm:mb-0">
                    <p className="font-bold">{x.titulo}: confirmar sin anticipo</p>
                    <p className="mt-0.5 max-w-[65ch]">{x.motivo}</p>
                    <p className="mt-0.5 text-sm text-tinta-2">{x.cliente}, {dinero(x.totalCentavos)}, {cuando(x.inicio, ctx.ahora, e.zonaHoraria)}. Lo pide {x.por}.</p>
                  </div>
                  <Resolver id={x.id} />
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="mt-8">
          <h2 className="mb-3 text-lg">Agenda</h2>
          {lista.length
            ? <ul className="grid gap-2">{lista.map((f) => <Franja key={f.id} f={f} ahora={ctx.ahora} zona={e.zonaHoraria} cantidad={v.cantidad} href={`/panel/eventos/${f.id}`} />)}</ul>
            : <Vacio titulo="No hay nada agendado">Lo que Gerencia reserve aparecerá aquí.</Vacio>}
        </section>

        {saldos.length > 0 && (
          <section className="mt-8">
            <h2 className="mb-3 flex items-baseline justify-between gap-4 text-lg">Por cobrar <span>{dinero(saldos.reduce((s, x) => s + x.saldoCentavos, 0))}</span></h2>
            <ul className="hoja divide-y divide-linea">
              {saldos.map((x) => (
                <li key={x.id}>
                  <Link href={`/panel/eventos/${x.id}`} className="flex items-center justify-between gap-4 px-5 py-3 hover:bg-[#f7f9fb]">
                    <span>
                      <span className="block font-bold">{x.titulo}</span>
                      <span className={`text-sm ${x.fin < ctx.ahora ? 'font-bold text-rojo' : 'text-tinta-2'}`}>
                        {x.cliente}. {x.fin < ctx.ahora ? `Terminó ${dia(x.fin, ctx.ahora, e.zonaHoraria)} y falta cobrar` : `Termina ${dia(x.fin, ctx.ahora, e.zonaHoraria)}`}
                      </span>
                    </span>
                    <b>{dinero(x.saldoCentavos)}</b>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </>
  );
}
