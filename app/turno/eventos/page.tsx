import type {Metadata, Viewport} from 'next';
import Link from 'next/link';
import {ArrowLeftIcon, CalendarBlankIcon, CaretLeftIcon, CaretRightIcon, CheckIcon} from '@/componentes/iconos.ts';
import {Mes, mesDe, otroMes} from '@/componentes/mes.tsx';
import {Refrescar} from '@/componentes/refrescar.tsx';
import {Dicho, Ser} from '@/componentes/ser.tsx';
import {Marca} from '@/componentes/ui.tsx';
import {empresaActual, requerir} from '@/lib/auth/cookies.ts';
import {aUtc, cuando, diaCorto, fechaLarga, fechaLocal, horaLocal, horario, sumarDias, variosDias} from '@/lib/fechas.ts';
import {agenda, type EventoDelEquipo} from '@/nucleo/agenda.ts';

export const metadata: Metadata = {title: 'Eventos'};
export const viewport: Viewport = {themeColor: '#ffffff'};

/** Cuánto se ve sin escoger un día. Lo de más allá está en el mes. */
const DIAS = 30;

/** El cuaderno de todos: qué toca hoy, qué viene y qué necesita cada evento. Sin precios. */
export default async function Eventos({searchParams}: {searchParams: Promise<{dia?: string; mes?: string}>}) {
  const ctx = await requerir('empleado');
  const [e, q] = await Promise.all([empresaActual(), searchParams]);
  const zona = e.zonaHoraria;
  const hoy = fechaLocal(ctx.ahora, zona);
  const vale = (f: unknown): f is string => typeof f === 'string' && /^\d{4}-\d\d-\d\d$/.test(f) && aUtc(f, '00:00', zona) !== null;
  const dia = vale(q.dia) ? q.dia : null;
  const mes = typeof q.mes === 'string' && vale(`${q.mes}-01`) ? q.mes : mesDe(dia ?? hoy);
  const abierto = Boolean(q.mes || dia);
  const entre = (a: string, b: string) => agenda(ctx, aUtc(a, '00:00', zona)!, aUtc(b, '00:00', zona)!);
  const [lista, delMes] = await Promise.all([dia ? entre(dia, sumarDias(dia, 1)) : agenda(ctx, ctx.ahora, aUtc(sumarDias(hoy, DIAS), '00:00', zona)!), entre(`${mes}-01`, `${otroMes(mes, 1)}-01`)]);

  // Un grupo que se queda tres días aparece en los tres.
  const marcas: Record<string, number> = {};
  for (const r of delMes) for (let f = fechaLocal(r.inicio, zona); f <= fechaLocal(new Date(r.fin.getTime() - 1), zona); f = sumarDias(f, 1)) marcas[f] = (marcas[f] ?? 0) + 1;
  const porDia = new Map<string, EventoDelEquipo[]>(dia ? [] : [[hoy, []]]);
  for (const r of lista) { const f = fechaLocal(r.inicio, zona); const d = dia ?? (f < hoy ? hoy : f); porDia.set(d, [...(porDia.get(d) ?? []), r]); }
  const nombreDia = (f: string) => `${f === hoy ? 'Hoy, ' : f === sumarDias(hoy, 1) ? 'Mañana, ' : ''}${fechaLarga(aUtc(f, '12:00', zona)!, zona)}`;

  const deHoy = porDia.get(hoy) ?? [];
  const proximo = lista.find((r) => fechaLocal(r.inicio, zona) > hoy);
  const dice = dia
    ? lista.length ? `${dia === hoy ? 'Hoy' : `El ${fechaLarga(aUtc(dia, '12:00', zona)!, zona)}`} hay ${lista.length === 1 ? '1 evento' : `${lista.length} eventos`}.` : 'Ese día no hay nada apuntado.'
    : deHoy.length === 1 ? `Hoy toca «${deHoy[0].titulo}», ${deHoy[0].inicio > ctx.ahora ? `a las ${horaLocal(deHoy[0].inicio, zona)}` : 'que ya empezó'}.`
    : deHoy.length ? `Hoy hay ${deHoy.length} eventos.`
    : proximo ? `Hoy no hay eventos. El próximo es «${proximo.titulo}», ${cuando(proximo.inicio, ctx.ahora, zona)}.` : 'No hay eventos apuntados por ahora.';
  const flecha = 'boton boton-icono';
  const calendario = (
    <Mes mes={mes} hoy={hoy} elegido={dia} marcas={marcas}
      antes={<Link className={flecha} href={`?mes=${otroMes(mes, -1)}`} aria-label="Mes anterior" scroll={false}><CaretLeftIcon size={18} /></Link>}
      despues={<Link className={flecha} href={`?mes=${otroMes(mes, 1)}`} aria-label="Mes siguiente" scroll={false}><CaretRightIcon size={18} /></Link>}
      dia={(f, props, n) => <Link href={`?dia=${f}`} scroll={false} {...props}>{n}</Link>} />
  );

  return (
    <main className="flex min-h-dvh flex-col">
      <Refrescar segundos={30} />
      <header className="pintada px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-4">
        <div className="mx-auto flex w-full max-w-5xl items-center gap-3">
          <Link href="/turno" className="boton boton-icono -ml-2" aria-label="Volver a mi turno"><ArrowLeftIcon size={21} aria-hidden /></Link>
          <Ser className="size-12" />
          <p className="min-w-0 flex-1 text-[1.0625rem] leading-snug font-medium tracking-[-0.012em] text-pretty"><Dicho texto={dice} /></p>
        </div>
      </header>
      <div className="mx-auto grid w-full max-w-5xl grid-cols-[minmax(0,1fr)] items-start gap-x-6 px-4 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] lg:grid-cols-[minmax(0,1fr)_22rem] lg:pt-6">
        <div className="min-w-0">
          <div className="flex items-center justify-between gap-3">
            <h1>Eventos</h1>
            {dia ? <Link href="/turno/eventos" className="boton boton-2">Ver todo</Link>
              : <Link href={abierto ? '/turno/eventos' : `?mes=${mes}`} scroll={false} aria-expanded={abierto} className="boton boton-2 lg:hidden"><CalendarBlankIcon size={18} aria-hidden /> {abierto ? 'Cerrar mes' : 'Mes'}</Link>}
          </div>
          {abierto && <div className="hoja mt-4 p-3 lg:hidden">{calendario}</div>}
          {[...porDia].sort(([a], [b]) => (a < b ? -1 : 1)).map(([f, suyos]) => (
            <section key={f} className="mt-5">
              <h2 className="text-[0.9375rem] font-medium text-tinta-2 first-letter:uppercase">{nombreDia(f)}</h2>
              {suyos.length ? <ul className="hoja mt-2 divide-y divide-linea overflow-hidden">{suyos.map((r) => <Evento key={r.id} r={r} zona={zona} completo={f === hoy || f === dia} />)}</ul>
                : <p className="mt-1">No hay eventos.</p>}
            </section>
          ))}
        </div>
        <aside className="hoja p-4 max-lg:hidden">{calendario}</aside>
      </div>
    </main>
  );
}

/** Lo de hoy se ve completo: qué necesita y qué le toca a quien mira. Lo de otros días, en una línea. Al tocarlo se abre la hoja del evento. */
function Evento({r, zona, completo}: {r: EventoDelEquipo; zona: string; completo: boolean}) {
  const largo = variosDias(r.inicio, r.fin);
  const falta = r.mio.filter((t) => !t.lista).length;
  const datos: [string, string][] = completo ? [
    ...(r.montaje ? [['Montaje', r.montaje] as [string, string]] : []), ...r.detalles.map((d): [string, string] => [d.nombre, d.valor]), ...r.horas.map((h): [string, string] => [h.hora, h.que]),
  ] : [];
  return (
    <li>
      <Link href={`/orden/${r.id}?de=eventos`} className="grid grid-cols-[3.25rem_minmax(0,1fr)_auto] items-start gap-x-3 px-4 py-3.5 transition-colors duration-100 hover:bg-suave">
        <span className="pt-px font-medium">{horaLocal(r.inicio, zona)}</span>
        <span className="min-w-0">
          <span className={`block font-medium break-words ${completo ? 'text-lg leading-snug' : ''}`}>{r.titulo}</span>
          <span className="block text-[0.875rem] text-tinta-2">{[r.lugares.join(' y '), `${r.cantidad} personas`, largo ? `hasta el ${diaCorto(fechaLocal(r.fin, zona))}` : completo && horario(r.inicio, r.fin, zona)].filter(Boolean).join(', ')}</span>
          {!r.confirmado && <span className="mt-1.5 block"><Marca nivel="amarillo" texto="Sin confirmar" /></span>}
          {datos.length > 0 && <span className="mt-2.5 grid gap-1">{datos.map(([k, v], i) => <span key={i} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-3 text-[0.9375rem]"><span className="text-tinta-2">{k}</span><span className="font-medium break-words">{v}</span></span>)}</span>}
          {completo && r.mio.length > 0 && (
            <span className="mt-3 block">
              <span className="block text-[0.875rem] text-tinta-2">{falta ? 'Lo que le toca a tu área' : 'Tu área ya terminó lo suyo'}</span>
              <span className="mt-1 grid gap-1">{r.mio.map((t) => <span key={t.id} className="flex items-start gap-2 text-[0.9375rem]">{t.lista ? <CheckIcon size={15} weight="bold" className="mt-1 shrink-0 text-verde-tinta" aria-label="Lista" /> : <span className="foco mt-[0.4375rem] mr-[3px] ml-1" aria-hidden />}<span className={t.lista ? 'text-tinta-2' : ''}>{t.titulo}</span></span>)}</span>
            </span>
          )}
          {!completo && falta > 0 && <span className="mt-0.5 block text-[0.875rem]">A tu área le {falta === 1 ? 'toca 1 cosa' : `tocan ${falta} cosas`}</span>}
        </span>
        <CaretRightIcon size={17} className="mt-1 text-tinta-3" aria-hidden />
      </Link>
    </li>
  );
}
