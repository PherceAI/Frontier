import type {Metadata} from 'next';
import Form from 'next/form';
import Link from 'next/link';
import {CalendarBlankIcon, CaretDownIcon, CaretLeftIcon, CaretRightIcon, MagnifyingGlassIcon, PlusIcon, XIcon} from '@/componentes/iconos.ts';
import {Mes, mesDe, otroMes} from '@/componentes/mes.tsx';
import {Refrescar} from '@/componentes/refrescar.tsx';
import {Renglon} from '@/componentes/renglon.tsx';
import {empresaActual, requerir} from '@/lib/auth/cookies.ts';
import {aUtc, fechaLarga, fechaLocal, sumarDias} from '@/lib/fechas.ts';
import {buscarEnCuaderno, loQueHayEntre, loQueSeDebe, loQueViene, type Renglon as Datos} from '@/nucleo/cuaderno.ts';

export const metadata: Metadata = {title: 'Cuaderno'};

export default async function Cuaderno({searchParams}: {searchParams: Promise<{dia?: string; mes?: string; busca?: string}>}) {
  const ctx = await requerir('gerencia', 'dueno');
  const [e, q] = await Promise.all([empresaActual(), searchParams]);
  const zona = e.zonaHoraria;
  const hoy = fechaLocal(ctx.ahora, zona);
  const busca = typeof q.busca === 'string' ? q.busca.trim() : '';
  const dia = !busca && typeof q.dia === 'string' && aUtc(q.dia, '00:00', zona) ? q.dia : null;
  const mes = typeof q.mes === 'string' && aUtc(`${q.mes}-01`, '00:00', zona) ? q.mes : mesDe(dia ?? hoy);
  const abierto = Boolean(q.mes || dia);
  const entre = (a: string, b: string) => loQueHayEntre(ctx, aUtc(a, '00:00', zona)!, aUtc(b, '00:00', zona)!);
  const [lista, delMes, deben] = await Promise.all([
    busca ? buscarEnCuaderno(ctx, busca) : dia ? entre(dia, sumarDias(dia, 1)) : loQueViene(ctx), entre(`${mes}-01`, `${otroMes(mes, 1)}-01`), busca || dia ? [] : loQueSeDebe(ctx),
  ]);

  // Un grupo que se queda tres días aparece en los tres.
  const marcas: Record<string, number> = {};
  for (const r of delMes) for (let f = fechaLocal(r.inicio, zona); f <= fechaLocal(new Date(r.fin.getTime() - 1), zona); f = sumarDias(f, 1)) marcas[f] = (marcas[f] ?? 0) + 1;
  // Lo que empezó antes y sigue en la casa va en hoy.
  const porDia = new Map<string, Datos[]>();
  for (const r of lista) { const f = fechaLocal(r.inicio, zona); const d = !dia && f < hoy ? hoy : f; porDia.set(d, [...(porDia.get(d) ?? []), r]); }
  const nombreDia = (f: string) => `${f === hoy ? 'Hoy, ' : f === sumarDias(hoy, 1) ? 'Mañana, ' : ''}${fechaLarga(aUtc(f, '12:00', zona)!, zona)}`;
  const flecha = 'boton boton-icono';
  const calendario = (
    <Mes mes={mes} hoy={hoy} elegido={dia} marcas={marcas}
      antes={<Link className={flecha} href={`?mes=${otroMes(mes, -1)}`} aria-label="Mes anterior" scroll={false}><CaretLeftIcon size={18} /></Link>}
      despues={<Link className={flecha} href={`?mes=${otroMes(mes, 1)}`} aria-label="Mes siguiente" scroll={false}><CaretRightIcon size={18} /></Link>}
      dia={(f, props, n) => <Link href={`?dia=${f}`} scroll={false} {...props}>{n}</Link>} />
  );

  return (
    <>
      <Refrescar segundos={30} />
      <h1>Cuaderno</h1>
      <Link href={dia && dia >= hoy ? `/panel/cotizar?fecha=${dia}` : '/panel/cotizar'} className="boton boton-marca boton-grande mt-4 w-full lg:hidden"><PlusIcon size={18} weight="bold" aria-hidden /> Cotizar</Link>

      <div className="mt-4 grid grid-cols-1 items-start gap-x-6 gap-y-4 lg:mt-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 max-lg:order-2">
          <div className="flex gap-2">
            <Form action="/panel" className="relative min-w-0 flex-1" role="search">
              <MagnifyingGlassIcon size={18} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-tinta-3" aria-hidden />
              <input key={busca} type="search" name="busca" className="campo pl-10" defaultValue={busca} placeholder="Buscar cliente o número" aria-label="Buscar por cliente, teléfono o número" maxLength={80} />
            </Form>
            {busca || dia
              ? <Link href="/panel" className="boton boton-2 shrink-0"><XIcon size={16} aria-hidden /> Ver todo</Link>
              : <Link href={abierto ? '/panel' : `?mes=${mes}`} scroll={false} aria-expanded={abierto} className="boton boton-2 shrink-0 lg:hidden"><CalendarBlankIcon size={18} aria-hidden /> Mes</Link>}
          </div>

          {abierto && <div className="hoja mt-4 p-3 lg:hidden">{calendario}</div>}

          {busca ? (
            <section className="mt-5">
              <h2 className="text-lg">{lista.length ? `Encontré ${lista.length}` : 'No encontré nada'}</h2>
              {lista.length ? <div className="hoja mt-3 divide-y divide-linea overflow-hidden">{lista.map((r) => <Renglon key={r.id} r={r} ahora={ctx.ahora} zona={zona} conFecha />)}</div>
                : <p className="mt-1 text-tinta-2">Prueba con el apellido, el teléfono o el número de la cotización.</p>}
            </section>
          ) : dia ? (
            <section className="mt-5">
              <h2 className="text-lg first-letter:uppercase">{nombreDia(dia)}</h2>
              {lista.length ? <div className="hoja mt-3 divide-y divide-linea overflow-hidden">{lista.map((r) => <Renglon key={r.id} r={r} ahora={ctx.ahora} zona={zona} />)}</div>
                : <p className="mt-1 text-tinta-2">{dia < hoy ? 'Ese día no hubo nada.' : 'Está libre todo el día.'}</p>}
              {dia >= hoy && <Link href={`/panel/cotizar?fecha=${dia}`} className="enlace mt-4 inline-flex min-h-11 items-center max-lg:hidden">Cotizar para este día</Link>}
            </section>
          ) : (
            <>
              {[...porDia].sort(([a], [b]) => (a < b ? -1 : 1)).map(([f, suyos]) => (
                <section key={f} className="mt-5">
                  <h2 className="text-[0.9375rem] font-medium text-tinta-2 first-letter:uppercase">{nombreDia(f)}</h2>
                  <div className="hoja mt-2 divide-y divide-linea overflow-hidden">{suyos.map((r) => <Renglon key={r.id} r={r} ahora={ctx.ahora} zona={zona} />)}</div>
                </section>
              ))}
              {!lista.length && <div className="hoja mt-5 px-6 py-10 text-center"><p className="text-lg font-medium">No hay nada apuntado</p><p className="mt-1 text-tinta-2">Lo que cotices aparece aquí, en su día.</p></div>}
              {deben.length > 0 && (
                <details className="mt-6">
                  <summary className="guardado"><span>Ya pasaron y deben: {deben.length}</span><CaretDownIcon size={16} aria-hidden /></summary>
                  <div className="hoja mt-3 divide-y divide-linea overflow-hidden">{deben.map((r) => <Renglon key={r.id} r={r} ahora={ctx.ahora} zona={zona} conFecha />)}</div>
                </details>
              )}
            </>
          )}
          <nav aria-label="Ajustes del cuaderno" className="mt-8 flex flex-wrap gap-x-4 border-t border-linea pt-3">
            <Link href="/panel/precios" className="quieto">Menús y precios</Link>
            <Link href="/panel/espacios" className="quieto">{e.vocabulario.recursos}</Link>
          </nav>
        </div>
        <aside className="hoja p-4 max-lg:hidden">{calendario}</aside>
      </div>
    </>
  );
}
