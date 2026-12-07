import type {Metadata} from 'next';
import Link from 'next/link';
import {ChevronLeft, ChevronRight, Plus} from 'lucide-react';
import {empresaActual, requerir} from '@/lib/auth/cookies.ts';
import {aUtc, diaCorto, diaSemana, fechaLocal, horario, sumarDias} from '@/lib/fechas.ts';
import {catalogo} from '@/nucleo/consultas.ts';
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
  const [{recursos}, ocupados] = await Promise.all([catalogo(ctx), ocupacion(ctx, aUtc(lunes, '00:00', zona)!, aUtc(sumarDias(lunes, 7), '00:00', zona)!)]);
  const de = (recursoId: string, d: string) => ocupados.filter((o) => o.recursoId === recursoId && fechaLocal(o.inicio, zona) === d);
  const flecha = 'boton boton-2 w-11 px-0';

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl">Del {diaCorto(lunes)} al {diaCorto(dias[6])}</h1>
        <div className="flex gap-2">
          <Link className={flecha} href={`?semana=${sumarDias(lunes, -7)}`} aria-label="Semana anterior"><ChevronLeft size={20} /></Link>
          <Link className="boton boton-2" href="/panel/calendario">Hoy</Link>
          <Link className={flecha} href={`?semana=${sumarDias(lunes, 7)}`} aria-label="Semana siguiente"><ChevronRight size={20} /></Link>
        </div>
      </div>
      <div className="hoja overflow-x-auto" tabIndex={0} role="region" aria-label="Calendario de la semana">
        <table className="w-full min-w-[60rem] table-fixed border-collapse text-left text-sm">
          <thead>
            <tr>
              <th className="sticky left-0 w-32 bg-papel px-3 py-2">{e.vocabulario.recurso}</th>
              {dias.map((d) => <th key={d} aria-current={d === hoy ? 'date' : undefined} className={`border-l border-linea px-3 py-2 ${d === hoy ? 'bg-[#e4ebf3]' : 'font-normal text-tinta-2'}`}>{diaCorto(d)}</th>)}
            </tr>
          </thead>
          <tbody>
            {recursos.map((r) => (
              <tr key={r.id} className="border-t border-linea">
                <th scope="row" className="sticky left-0 bg-papel px-3 py-3 align-top">{r.nombre}{r.capacidad && <span className="block font-normal text-tinta-2">hasta {r.capacidad}</span>}</th>
                {dias.map((d) => (
                  <td key={d} className={`h-28 border-l border-linea p-1.5 align-top ${d < hoy ? 'bg-[#f6f8fa]' : ''}`}>
                    <div className="flex h-full flex-col gap-1.5">
                      {de(r.id, d).map((o) => (
                        <Link key={o.operacionId} href={`/panel/eventos/${o.operacionId}`}
                          className={`block rounded px-2 py-1.5 leading-snug ${o.estado === 'tentativa' ? 'border border-dashed border-[#7d8fa3] hover:bg-[#f1f5f9]' : 'bg-accion text-white hover:bg-accion-2'}`}>
                          <b className="block break-words">{o.titulo}</b>
                          {horario(o.inicio, o.fin, zona)}
                          {o.estado === 'tentativa' && <span className="block">Sin confirmar</span>}
                        </Link>
                      ))}
                      {d >= hoy && (
                        <Link href={`/panel/nuevo?fecha=${d}&recurso=${r.id}`} aria-label={`Reservar ${r.nombre} el ${diaCorto(d)}`}
                          className="flex min-h-8 flex-1 items-center justify-center rounded text-[#7d8fa3] hover:bg-[#eef2f6] hover:text-tinta">
                          <Plus size={16} />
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
      <p className="mt-3 text-sm text-tinta-2">
        Cada reserva también ocupa {e.politicas.preparacionMin} minutos antes y {e.politicas.retiroMin} después, para preparar y retirar.
      </p>
    </>
  );
}
