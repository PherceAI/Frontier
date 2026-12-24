import type {Metadata} from 'next';
import Link from 'next/link';
import {CaretLeftIcon, CaretRightIcon, PlusIcon, UsersIcon} from '@/componentes/iconos.ts';
import {Luces} from '@/componentes/luces.tsx';
import {avanceDe} from '@/componentes/mando/mapa.tsx';
import {dibujoDeClase, tonoDeClase} from '@/componentes/mando/pista.tsx';
import {Encabezado} from '@/componentes/ui.tsx';
import {empresaActual, requerir} from '@/lib/auth/cookies.ts';
import {aUtc, diaCorto, diaSemana, fechaLocal, horario, partesDia, sumarDias} from '@/lib/fechas.ts';
import {catalogo, estadias, franjas} from '@/nucleo/consultas.ts';
import {clasesDe} from '@/nucleo/reglas.ts';
import {ocupacion} from '@/nucleo/reservas.ts';

export const metadata: Metadata = {title: 'Calendario'};

export default async function Calendario({searchParams}: {searchParams: Promise<{semana?: string}>}) {
  const ctx = await requerir('gerencia', 'dueno');
  const e = await empresaActual();
  const zona = e.zonaHoraria;
  const hoy = fechaLocal(ctx.ahora, zona);
  const {semana} = await searchParams;
  const base = semana && aUtc(semana, '00:00', zona) ? semana : hoy;
  const lunes = sumarDias(base, -((diaSemana(base) + 6) % 7));
  const dias = Array.from({length: 7}, (_, i) => sumarDias(lunes, i));
  const [desde, hasta] = [aUtc(lunes, '00:00', zona)!, aUtc(sumarDias(lunes, 7), '00:00', zona)!];
  const [{recursos}, ocupados, lista, grupos] = await Promise.all([catalogo(ctx), ocupacion(ctx, desde, hasta), franjas(ctx), estadias(ctx, desde, hasta)]);
  const lucesDe = new Map(lista.map((f) => [f.id, f.luces]));
  const del = (d: string, recursoId?: string) => ocupados.filter((o) => (!recursoId || o.recursoId === recursoId) && fechaLocal(o.inicio, zona) === d);
  const numero = (d: string) => partesDia(aUtc(d, '12:00', zona)!, zona);
  const nombreDe = new Map(recursos.map((r) => [r.id, r.nombre]));

  const ficha = (o: (typeof ocupados)[number], conLugar = false) => {
    const tentativa = o.estado === 'tentativa';
    return (
      <Link key={o.operacionId + o.recursoId} href={`/panel/eventos/${o.operacionId}`} style={tonoDeClase(undefined)}
        className={`tono block rounded-xl px-2.5 py-2 text-[0.8125rem] leading-snug text-(--tono-tinta) transition-shadow duration-150 hover:shadow-[0_0_0_1.5px_var(--tono)] ${tentativa ? 'outline-[1.5px] -outline-offset-[1.5px] outline-(--tono-medio) outline-dashed' : 'bg-(--tono-suave)'}`}>
        <span className="block text-xs">{horario(o.inicio, o.fin, zona)}</span>
        <span className="block font-medium break-words">{o.titulo}</span>
        {(conLugar || tentativa) && <span className="block text-xs">{[conLugar && nombreDe.get(o.recursoId), tentativa && 'Sin confirmar'].filter(Boolean).join('. ')}</span>}
        {!tentativa && (lucesDe.get(o.operacionId)?.length ?? 0) > 0 && <Luces luces={lucesDe.get(o.operacionId)!} className="mt-1.5 !gap-0.5" />}
      </Link>
    );
  };

  // Un grupo no ocupa un salón: es una barra que cruza los días que está en la casa y se llena con lo que ya está listo.
  const estadia = (g: (typeof grupos)[number], style?: React.CSSProperties) => {
    const clase = clasesDe(e.vocabulario).find((c) => c.clave === g.clase);
    const Dibujo = dibujoDeClase(clase);
    return (
      <Link key={g.id} href={`/panel/eventos/${g.id}`} style={{...tonoDeClase(clase), ...style}} className={`tono tramo !h-9 hover:shadow-[0_0_0_1.5px_var(--tono)] [@media(pointer:coarse)]:!h-11 ${g.estado === 'tentativa' ? 'tramo-apartado' : ''}`}>
        <span className="lleno" style={{width: `${avanceDe(lucesDe.get(g.id) ?? []) * 100}%`}} aria-hidden />
        <Dibujo size={16} className="shrink-0" aria-hidden /><span className="min-w-0 flex-1 truncate">{g.titulo}</span>
        <span className="flex shrink-0 items-center gap-1 text-xs"><UsersIcon size={15} aria-hidden />{g.cantidad}</span>
      </Link>
    );
  };
  const enDia = (d: Date) => Math.round((Date.parse(fechaLocal(d, zona)) - Date.parse(lunes)) / 86_400_000);

  return (
    <>
      <Encabezado titulo="Calendario" detalle={`Del ${diaCorto(lunes)} al ${diaCorto(dias[6])}`}>
        <div className="flex flex-wrap gap-2">
          <Link className="boton boton-2 w-[2.375rem] px-0" href={`?semana=${sumarDias(lunes, -7)}`} aria-label="Semana anterior"><CaretLeftIcon size={17} /></Link>
          <Link className="boton boton-2" href="/panel/calendario">Hoy</Link>
          <Link className="boton boton-2 w-[2.375rem] px-0" href={`?semana=${sumarDias(lunes, 7)}`} aria-label="Semana siguiente"><CaretRightIcon size={17} /></Link>
          <Link href="/panel/espacios" className="boton boton-2">{e.vocabulario.recursos}</Link>
        </div>
      </Encabezado>

      {/* Teléfono: la semana como lista, sin desplazamiento lateral. */}
      <ol className="hoja divide-y divide-linea px-4 lg:hidden">
        {dias.map((d) => (
          <li key={d} className="grid grid-cols-[2.75rem_minmax(0,1fr)] gap-3 py-4">
            <span className="text-center">
              <span className="block text-[0.8125rem] text-tinta-2">{numero(d).semana}</span>
              <span className={`mx-auto mt-0.5 flex size-7 items-center justify-center rounded-full font-medium ${d === hoy ? 'bg-bosque text-white' : d < hoy ? 'text-tinta-3' : ''}`}>{numero(d).numero}</span>
            </span>
            <span className="space-y-2">
              {grupos.filter((g) => fechaLocal(g.inicio, zona) === d || (d === lunes && g.inicio < desde)).map((g) => estadia(g))}
              {del(d).map((o) => ficha(o, true))}
              {d >= hoy && <Link href={`/panel/nuevo?fecha=${d}`} className="flex min-h-11 items-center gap-2 px-1 text-sm font-medium text-marca"><PlusIcon size={15} weight="bold" aria-hidden /> Reservar</Link>}
            </span>
          </li>
        ))}
      </ol>

      <div className="hoja hidden overflow-hidden lg:block">
        <table className="w-full table-fixed border-collapse text-left">
          <thead>
            <tr>
              <th className="w-36 px-5 py-2 text-[0.8125rem] font-normal text-tinta-2">{e.vocabulario.recurso}</th>
              {dias.map((d) => (
                <th key={d} aria-current={d === hoy ? 'date' : undefined} className="border-l border-linea px-2.5 py-2 font-normal">
                  <span className="block text-[0.8125rem] text-tinta-2">{numero(d).semana}</span>
                  <span className={`-ml-1 flex size-7 items-center justify-center rounded-full font-medium ${d === hoy ? 'bg-bosque text-white' : d < hoy ? 'text-tinta-3' : ''}`}>{numero(d).numero}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {clasesDe(e.vocabulario).filter((c) => c.sinRecurso).map((c) => (
              <tr key={c.clave} className="border-t border-linea">
                <th scope="row" className="px-5 py-3 align-top font-medium">{c.plural}</th>
                <td colSpan={7} className="relative p-0 align-top">
                  <div className="absolute inset-0 grid grid-cols-7">
                    {dias.map((d) => <Link key={d} href={d >= hoy ? `/panel/nuevo?fecha=${d}&clase=${c.clave}` : `?semana=${lunes}`} tabIndex={d >= hoy ? undefined : -1} aria-hidden={d < hoy || undefined} aria-label={`Reservar ${c.nombre.toLowerCase()} desde el ${diaCorto(d)}`}
                      className={`flex items-end justify-center border-l border-linea pb-3 text-marca ${d < hoy ? 'pointer-events-none bg-suave text-transparent' : 'opacity-100 [&>svg]:opacity-0 [&>svg]:transition-opacity hover:[&>svg]:opacity-100 focus-visible:[&>svg]:opacity-100'}`}><PlusIcon size={17} weight="bold" /></Link>)}
                  </div>
                  <div className="pointer-events-none relative grid min-h-16 grid-cols-7 content-start gap-y-1.5 py-1.5 pb-8 [&>a]:pointer-events-auto">
                    {grupos.filter((g) => g.clase === c.clave).map((g) => estadia(g, {gridColumn: `${Math.max(0, enDia(g.inicio)) + 1} / ${Math.min(6, enDia(g.fin)) + 2}`, marginInline: 4}))}
                  </div>
                </td>
              </tr>
            ))}
            {recursos.map((r) => (
              <tr key={r.id} className="border-t border-linea">
                <th scope="row" className="px-5 py-3 align-top font-medium">{r.nombre}{r.capacidad && <span className="block text-[0.8125rem] font-normal text-tinta-2">Hasta {r.capacidad}</span>}</th>
                {dias.map((d) => (
                  <td key={d} className={`h-28 border-l border-linea p-1 align-top ${d < hoy ? 'bg-suave' : ''}`}>
                    <div className="group flex h-full flex-col gap-1">
                      {del(d, r.id).map((o) => ficha(o))}
                      {d >= hoy && (
                        <Link href={`/panel/nuevo?fecha=${d}&recurso=${r.id}`} aria-label={`Reservar ${r.nombre} el ${diaCorto(d)}`}
                          className="flex min-h-9 flex-1 items-center justify-center rounded-xl text-marca opacity-0 transition-[opacity,background-color] duration-200 group-hover:opacity-60 hover:bg-marca-suave hover:opacity-100! focus-visible:opacity-100 [@media(hover:none)]:opacity-60">
                          <PlusIcon size={17} weight="bold" />
                        </Link>
                      )}
                    </div>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-[0.8125rem] text-tinta-2">Cada reserva también ocupa {e.politicas.preparacionMin} minutos antes y {e.politicas.retiroMin} después, para preparar y retirar.</p>
    </>
  );
}
