import type {Metadata} from 'next';
import Link from 'next/link';
import {CaretLeftIcon, CaretRightIcon, PlusIcon} from '@/componentes/iconos.ts';
import {Luces} from '@/componentes/luces.tsx';
import {Encabezado} from '@/componentes/ui.tsx';
import {empresaActual, requerir} from '@/lib/auth/cookies.ts';
import {aUtc, diaCorto, diaSemana, fechaLocal, horario, partesDia, sumarDias} from '@/lib/fechas.ts';
import {catalogo, franjas} from '@/nucleo/consultas.ts';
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
  const [{recursos}, ocupados, lista] = await Promise.all([catalogo(ctx), ocupacion(ctx, aUtc(lunes, '00:00', zona)!, aUtc(sumarDias(lunes, 7), '00:00', zona)!), franjas(ctx)]);
  const lucesDe = new Map(lista.map((f) => [f.id, f.luces]));
  const del = (d: string, recursoId?: string) => ocupados.filter((o) => (!recursoId || o.recursoId === recursoId) && fechaLocal(o.inicio, zona) === d);
  const numero = (d: string) => partesDia(aUtc(d, '12:00', zona)!, zona);
  const nombreDe = new Map(recursos.map((r) => [r.id, r.nombre]));

  const ficha = (o: (typeof ocupados)[number], conLugar = false) => (
    <Link key={o.operacionId + o.recursoId} href={`/panel/eventos/${o.operacionId}`}
      className={`block rounded-2xl px-3 py-3 text-sm leading-snug transition-transform duration-300 ease-salida hover:-translate-y-0.5 ${o.estado === 'tentativa' ? 'border-[1.5px] border-dashed border-[#a9b5d0] bg-papel' : 'noche bg-linear-160 from-[#2f61f2] to-[#102f9c] text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.3),0_12px_20px_-12px_rgb(16_47_156/0.9)]'}`}>
      <span className={`block text-[0.8125rem] ${o.estado === 'tentativa' ? 'text-tinta-2' : 'text-white/90'}`}>{horario(o.inicio, o.fin, zona)}</span>
      <span className="mt-0.5 block font-semibold break-words">{o.titulo}</span>
      {(conLugar || o.estado === 'tentativa') && <span className={`block text-[0.8125rem] ${o.estado === 'tentativa' ? 'text-tinta-2' : 'text-white/90'}`}>{[conLugar && nombreDe.get(o.recursoId), o.estado === 'tentativa' && 'Sin confirmar'].filter(Boolean).join('. ')}</span>}
      {o.estado !== 'tentativa' && (lucesDe.get(o.operacionId)?.length ?? 0) > 0 && <Luces luces={lucesDe.get(o.operacionId)!} className="mt-2.5 !gap-1 [&_.foco]:h-3 [&_.foco]:w-[5px]" />}
    </Link>
  );

  return (
    <>
      <Encabezado titulo="Calendario" detalle={`Del ${diaCorto(lunes)} al ${diaCorto(dias[6])}`}>
        <div className="flex gap-2">
          <Link className="boton boton-2 w-11 px-0" href={`?semana=${sumarDias(lunes, -7)}`} aria-label="Semana anterior"><CaretLeftIcon size={17} weight="bold" /></Link>
          <Link className="boton boton-2" href="/panel/calendario">Hoy</Link>
          <Link className="boton boton-2 w-11 px-0" href={`?semana=${sumarDias(lunes, 7)}`} aria-label="Semana siguiente"><CaretRightIcon size={17} weight="bold" /></Link>
        </div>
      </Encabezado>

      {/* Teléfono: la semana como lista, sin desplazamiento lateral. */}
      <ol className="hoja divide-y divide-linea px-4 lg:hidden">
        {dias.map((d) => (
          <li key={d} className="grid grid-cols-[2.75rem_minmax(0,1fr)] gap-3 py-4">
            <span className="text-center">
              <span className="block text-[0.8125rem] text-tinta-2">{numero(d).semana}</span>
              <span className={`mx-auto mt-0.5 flex size-9 items-center justify-center rounded-full text-lg font-semibold ${d === hoy ? 'bg-azul text-white' : d < hoy ? 'text-tinta-3' : ''}`}>{numero(d).numero}</span>
            </span>
            <span className="space-y-2">
              {del(d).map((o) => ficha(o, true))}
              {d >= hoy && <Link href={`/panel/nuevo?fecha=${d}`} className="flex min-h-11 items-center gap-2 px-1 text-sm font-medium text-azul"><PlusIcon size={15} weight="bold" aria-hidden /> Reservar</Link>}
            </span>
          </li>
        ))}
      </ol>

      <div className="hoja hidden overflow-hidden lg:block">
        <table className="w-full table-fixed border-collapse text-left">
          <thead>
            <tr>
              <th className="w-36 px-5 py-4 text-sm">{e.vocabulario.recurso}</th>
              {dias.map((d) => (
                <th key={d} aria-current={d === hoy ? 'date' : undefined} className="border-l border-linea px-3 py-3 font-normal">
                  <span className="block text-[0.8125rem] text-tinta-2">{numero(d).semana}</span>
                  <span className={`mt-0.5 -ml-1 flex size-8 items-center justify-center rounded-full font-semibold ${d === hoy ? 'bg-azul text-white' : d < hoy ? 'text-tinta-3' : ''}`}>{numero(d).numero}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {recursos.map((r) => (
              <tr key={r.id} className="border-t border-linea">
                <th scope="row" className="px-5 py-4 align-top">{r.nombre}{r.capacidad && <span className="mt-0.5 block text-sm font-normal text-tinta-2">Hasta {r.capacidad}</span>}</th>
                {dias.map((d) => (
                  <td key={d} className={`h-36 border-l border-linea p-2 align-top ${d < hoy ? 'bg-[#f8faff]' : ''}`}>
                    <div className="group flex h-full flex-col gap-2">
                      {del(d, r.id).map((o) => ficha(o))}
                      {d >= hoy && (
                        <Link href={`/panel/nuevo?fecha=${d}&recurso=${r.id}`} aria-label={`Reservar ${r.nombre} el ${diaCorto(d)}`}
                          className="flex min-h-9 flex-1 items-center justify-center rounded-xl text-azul opacity-0 transition-[opacity,background-color] duration-200 group-hover:opacity-60 hover:bg-azul-suave hover:opacity-100! focus-visible:opacity-100 [@media(hover:none)]:opacity-60">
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
      <p className="mt-4 text-sm text-tinta-2">Cada reserva también ocupa {e.politicas.preparacionMin} minutos antes y {e.politicas.retiroMin} después, para preparar y retirar.</p>
    </>
  );
}
