import type {Metadata} from 'next';
import {CaretDownIcon} from '@/componentes/iconos.ts';
import {Barras, Mini, Tabla, type Dia} from '@/componentes/numeros/barras.tsx';
import {TarjetaHallazgo} from '@/componentes/numeros/hallazgo.tsx';
import {Dibujo, Dicho, Ser} from '@/componentes/ser.tsx';
import {Vacio} from '@/componentes/ui.tsx';
import {Vivo} from '@/componentes/vivo.tsx';
import {empresaActual, parteActual, requerir} from '@/lib/auth/cookies.ts';
import {diaCorto, sumarDias} from '@/lib/fechas.ts';
import {cruzarHistoria, media, type Hallazgo} from '@/nucleo/cruces.ts';
import {enNumero} from '@/nucleo/en-numero.ts';
import {yaEncargado} from '@/nucleo/fuentes.ts';
import {historia, type Serie} from '@/nucleo/numeros.ts';
import {crucesDe} from '@/rubros/index.ts';

export const metadata: Metadata = {title: 'Números'};

const SEMANA = 7;
const DIBUJADOS = 35;

/** Los mismos días para todos, también los que nadie contó: el hueco se ve y los dibujos se pueden comparar. */
function enDias(hoy: string, valores: Map<string, number>, texto: (n: number) => string): Dia[] {
  return Array.from({length: DIBUJADOS}, (_, i) => sumarDias(hoy, i - DIBUJADOS)).map((d) => ({
    dia: d, etiqueta: diaCorto(d), valor: valores.get(d) ?? null, texto: valores.has(d) ? texto(valores.get(d)!) : '', reciente: d >= sumarDias(hoy, -SEMANA),
  }));
}

function resumen(h: Hallazgo[]): string {
  const nuevos = h.filter((x) => x.estado === 'distinto').length;
  const iguales = h.filter((x) => x.estado === 'igual').length;
  if (nuevos) return `Al juntar los números de todas las aplicaciones veo ${nuevos === 1 ? 'una cosa' : `${nuevos} cosas`} que vale la pena mirar.${iguales ? ' Lo demás va como siempre.' : ''}`;
  return iguales ? 'Junté los números de todas las aplicaciones y todo va como siempre.' : 'Voy guardando los números de cada día. Cuando haya suficientes para comparar, aquí te digo qué cambió.';
}

/** Un número de una aplicación: el último día a la vista y los demás al tocarlo. */
function Numero({s, hoy}: {s: Serie; hoy: string}) {
  const dias = enDias(hoy, s.dias, (n) => enNumero(n, s.unidad));
  const ultimo = dias.findLast((d) => d.valor !== null);
  if (!ultimo) return null;
  const antes = dias.flatMap((d) => (!d.reciente && d.valor !== null ? [d.valor] : []));
  return (
    <li>
      <details className="group">
        <summary className="flex min-h-14 items-center gap-3 px-4 py-2.5 hover:bg-suave sm:px-5">
          <span className="min-w-0 flex-1"><span className="block text-[0.8125rem] text-pretty text-tinta-2">{s.nombre}</span><span className="font-medium">{ultimo.texto}</span> <span className="text-[0.8125rem] text-tinta-2">{ultimo.dia === sumarDias(hoy, -1) ? 'ayer' : ultimo.etiqueta}</span></span>
          <Mini dias={dias} />
          <CaretDownIcon size={13} className="shrink-0 text-tinta-3 transition-transform duration-150 group-open:rotate-180" aria-hidden />
        </summary>
        <div className="px-4 pt-2 pb-4 sm:px-5">
          <Barras dias={dias} siempre={antes.length > SEMANA ? {valor: media(antes), texto: enNumero(media(antes), s.unidad === '$' ? '$' : null)} : null} />
          <div className="mt-3 max-h-56 overflow-y-auto"><Tabla dias={dias} titulo={s.nombre} /></div>
        </div>
      </details>
    </li>
  );
}

export default async function Numeros() {
  const ctx = await requerir('gerencia', 'dueno');
  const [e, p, h] = await Promise.all([empresaActual(), parteActual(), historia(ctx)]);
  const cruces = crucesDe(e.rubro);
  const hallazgos = cruzarHistoria(h, cruces);
  const nuevos = hallazgos.filter((x) => x.estado === 'distinto');
  const iguales = hallazgos.filter((x) => x.estado === 'igual');
  const faltan = hallazgos.filter((x) => x.estado === 'pocos');
  const encargados = await yaEncargado(ctx, nuevos.map((x) => `cruce:${x.clave}`));
  const dice = resumen(hallazgos);
  const areas = p.areas.map(({id, clave, nombre}) => ({id, clave, nombre}));
  // Dos columnas parejas: cada aplicación va a la que tenga menos filas.
  const columnas: [string, Serie[]][][] = [[], []];
  const filas = (c: [string, Serie[]][]) => c.reduce((n, [, s]) => n + s.length + 1, 0);
  for (const una of Map.groupBy(h.series, (s) => s.app)) columnas[filas(columnas[0]) <= filas(columnas[1]) ? 0 : 1].push(una);
  return (
    <div className="grid grid-cols-1 gap-10">
      <Vivo />
      <header className="pintada p-4 pb-[4.5rem] max-lg:-mx-4 sm:max-lg:-mx-6 max-lg:-mt-6 sm:p-5 sm:pb-6">
        <Dibujo dice={dice} />
        <div className="flex items-center gap-3.5"><Ser estado={nuevos.some((x) => x.bueno === false) ? 'atento' : 'calma'} className="size-15" /><h1 className="saluda">Números</h1></div>
        <p className="dice sm:max-w-[min(34em,62%)]" data-largo={dice.length > 96 ? '' : undefined}><Dicho texto={dice} /></p>
      </header>

      {hallazgos.length > 0 && (
        <section aria-label="Al juntarlos">
          <h2 className="mb-3 text-lg">Al juntarlos</h2>
          <ul className="grid grid-cols-1 items-start gap-3 lg:grid-cols-2">
            {nuevos.map((x) => {
            const cual = encargados.get(`cruce:${x.clave}`);
            return <TarjetaHallazgo key={x.clave} h={x} dias={enDias(h.hoy, new Map(x.puntos.map((d) => [d.dia, d.valor])), (n) => enNumero(n, cruces.find((c) => c.clave === x.clave)!.mira.unidad))} encargado={cual ? cual.quien ?? cual.area : null} areas={areas} gente={p.personas} zona={p.zona} ahora={p.ahora} />;
            })}
            {/* Con un número impar de hallazgos, estos dos llenan el lugar que queda. */}
            {iguales.length + faltan.length > 0 && (
              <li className={`grid grid-cols-1 items-start gap-3 ${nuevos.length % 2 ? '' : 'lg:col-span-2 lg:grid-cols-2'}`}>
                {iguales.length > 0 && (
                  <div className="hoja px-4 py-1 sm:px-5">
                    <h3 className="border-b border-linea py-3 text-[0.9375rem]">Va como siempre</h3>
                    <dl className="divide-y divide-linea">{iguales.map((x) => <div key={x.clave} id={x.clave} className="scroll-my-24 py-3"><dt className="font-medium">{x.titulo}</dt><dd className="text-[0.875rem] text-pretty text-tinta-2">{x.dice}</dd></div>)}</dl>
                  </div>
                )}
                {faltan.length > 0 && (
                  <div className="hoja px-4 py-1 sm:px-5">
                    <h3 className="border-b border-linea py-3 text-[0.9375rem]">Todavía junto días</h3>
                    <dl className="divide-y divide-linea">{faltan.map((x) => (
                      <div key={x.clave} id={x.clave} className="scroll-my-24 py-3">
                        <dt className="font-medium">{x.titulo}</dt>
                        <dd className="mt-1 flex items-center justify-between gap-3 text-[0.8125rem] text-tinta-2"><span className="flex flex-wrap gap-1" aria-hidden>{Array.from({length: x.necesita}, (_, i) => <i key={i} className={`foco ${i < x.tiene ? 'foco-hecha' : ''}`} />)}</span><span className="shrink-0">{x.tiene} de {x.necesita} días</span></dd>
                      </div>
                    ))}</dl>
                  </div>
                )}
              </li>
            )}
          </ul>
        </section>
      )}

      <section aria-label="Día por día">
        <h2 className="mb-3 text-lg">Día por día</h2>
        {h.series.length ? (
          <div className="grid grid-cols-1 items-start gap-3 lg:grid-cols-2">{columnas.map((c, i) => c.length > 0 && <div key={i} className="grid grid-cols-1 gap-3">{c.map(([app, series]) => (
            <div key={app} className="hoja overflow-hidden">
              <h3 className="border-b border-linea px-4 py-3 text-[0.9375rem] sm:px-5">{app}</h3>
              <ul className="divide-y divide-linea">{series.map((s) => <Numero key={s.clave} s={s} hoy={h.hoy} />)}</ul>
            </div>
          ))}</div>)}</div>
        ) : <Vacio titulo="Aún no hay números">Cuando las otras aplicaciones cuenten sus días, aquí se comparan.</Vacio>}
      </section>
    </div>
  );
}
