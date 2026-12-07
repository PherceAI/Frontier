import Link from 'next/link';
import type {Franja, Luz} from '@/nucleo/consultas.ts';
import {aUtc, dia, faltan, fechaLocal, horaLocal, sumarDias} from '@/lib/fechas.ts';
import {IconoArea} from './area.tsx';
import {luzDe} from './luces.tsx';

const HORA = 3_600_000;
const ANTES_H = 6;
const VENTANA_H = 78;
const AURA = {hecha: 'shadow-[0_0_0_2px_#fff]', activa: 'shadow-[0_0_0_2px_#7fa2ff]', luego: 'brightness-[0.62] saturate-[0.55] shadow-[0_0_0_2px_#0a1538]', amarillo: 'shadow-[0_0_0_3px_#ffc83d]', naranja: 'shadow-[0_0_0_3px_#ff8a47]', rojo: 'shadow-[0_0_0_3px_#ff6166]'};
const GRAVE = ['hecha', 'luego', 'activa', 'amarillo', 'naranja', 'rojo'] as const;

/** Las próximas 72 horas, un carril por evento. Cada pieza está donde vence; el bloque blanco es el evento. */
export function Linea({lista, ahora, zona}: {lista: Franja[]; ahora: Date; zona: string}) {
  const desde = ahora.getTime() - ANTES_H * HORA;
  const hasta = desde + VENTANA_H * HORA;
  const x = (d: Date) => Math.min(100, Math.max(0, ((d.getTime() - desde) / (hasta - desde)) * 100));
  const dentro = (d: Date) => d.getTime() >= desde && d.getTime() <= hasta;
  const carriles = lista.filter((f) => f.luces.some((l) => dentro(l.venceEn)) || (f.fin.getTime() >= desde && f.inicio.getTime() <= hasta)).slice(0, 5);
  if (!carriles.length) return null;
  const hoy = fechaLocal(ahora, zona);
  const dias = [0, 1, 2, 3].map((n) => ({fecha: sumarDias(hoy, n), en: aUtc(sumarDias(hoy, n), '00:00', zona)!}));
  const noches = [-1, 0, 1, 2, 3].map((n) => [aUtc(sumarDias(hoy, n), '21:00', zona)!, aUtc(sumarDias(hoy, n + 1), '07:00', zona)!]);

  return (
    <div className="relative mt-9 grid grid-cols-[14.5rem_minmax(0,1fr)]" role="list" aria-label="Próximas 72 horas">
      <div className="pointer-events-none absolute inset-y-0 right-0 left-[14.5rem]" aria-hidden>
        {noches.map(([a, b]) => x(b) > x(a) && <span key={+a} className="absolute top-8 bottom-0 bg-black/20" style={{left: `${x(a)}%`, width: `${x(b) - x(a)}%`}} />)}
        {dias.map((d) => (dentro(d.en) || d.fecha === hoy) && (
          <span key={d.fecha} className="absolute inset-y-0 border-l border-white/15 pl-2.5 text-sm font-medium text-white/85 first-letter:uppercase" style={{left: `${x(d.en)}%`}}>{x(d.en) < 93 && dia(aUtc(d.fecha, '12:00', zona)!, ahora, zona)}</span>
        ))}
        <span className="absolute top-8 bottom-0 z-10 w-0.5 -translate-x-1/2 rounded-full bg-[#6ff0b0] shadow-[0_2px_14px_#6ff0b0]" style={{left: `${x(ahora)}%`}}>
          <span className="absolute -top-1 left-1/2 -translate-x-1/2 -translate-y-full rounded-full bg-[#6ff0b0] px-2 py-0.5 text-xs font-semibold text-noche">{horaLocal(ahora, zona)}</span>
        </span>
      </div>
      <div className="col-span-2 h-8" />
      {carriles.map((f) => {
        const grupos = new Map<number, Luz[]>();
        for (const l of f.luces.filter((l) => dentro(l.venceEn) || (l.trabada && l.estado !== 'verificada'))) grupos.set(+l.venceEn, [...(grupos.get(+l.venceEn) ?? []), l]);
        return (
          <div key={f.id} role="listitem" className="group/carril col-span-2 grid grid-cols-subgrid border-t border-white/10">
            <Link href={`/panel/eventos/${f.id}`} className="min-w-0 py-4 pr-5 leading-snug">
              <span className="line-clamp-2 font-semibold text-balance group-hover/carril:underline">{f.titulo}</span>
              <span className="block text-sm text-white/75">{f.estado === 'tentativa' ? 'Sin confirmar' : f.inicio > ahora ? `Empieza ${faltan(f.inicio, ahora)}` : f.fin > ahora ? 'En curso' : 'Terminó'}</span>
            </Link>
            <div className="relative min-h-[4.75rem]">
              {f.inicio.getTime() < hasta && f.fin.getTime() > desde && (
                <Link href={`/panel/eventos/${f.id}`} title={`${f.titulo}, ${horaLocal(f.inicio, zona)}`} aria-hidden tabIndex={-1}
                  className={`absolute top-1/2 h-11 -translate-y-1/2 min-w-[3.375rem] rounded-xl px-2.5 text-[0.8125rem] leading-[2.75rem] font-semibold whitespace-nowrap ${f.estado === 'tentativa' ? 'border-2 border-dashed border-white/45' : 'bg-white text-azul-2 shadow-[0_6px_24px_-4px_rgb(130_165_255/0.8)]'}`}
                  style={x(f.inicio) > 94 ? {right: 0} : {left: `${x(f.inicio)}%`, width: `${x(f.fin) - x(f.inicio)}%`}}>{horaLocal(f.inicio, zona)}</Link>
              )}
              {[...grupos].map(([en, luces]) => {
                const areas = [...new Set(luces.map((l) => l.areaClave))];
                return (
                  <span key={en} className="absolute top-1/2 z-[5] flex -translate-x-full -translate-y-1/2 -space-x-1.5 pr-1.5" style={{left: `${Math.max(3 + areas.length, x(new Date(en)))}%`}}>
                    {areas.map((clave) => {
                      const suyas = luces.filter((l) => l.areaClave === clave);
                      const luz = suyas.map(luzDe).sort((a, b) => GRAVE.indexOf(b) - GRAVE.indexOf(a))[0];
                      return (
                        <span key={clave} className={`relative transition-transform duration-300 ease-salida hover:z-10 hover:-translate-y-1 ${suyas.length > 1 ? 'z-[1]' : ''}`} title={`${suyas[0].area}, hasta las ${horaLocal(new Date(en), zona)}: ${suyas.map((l) => l.titulo).join(', ')}`}>
                          <span className={`block rounded-[32%] ${AURA[luz]}`}><IconoArea clave={clave} className="size-8" tamano={17} /></span>
                          {suyas.length > 1 && <span className="absolute -right-1 -bottom-1.5 flex size-4 items-center justify-center rounded-full bg-white text-[0.6875rem] font-bold text-noche" aria-hidden>{suyas.length}</span>}
                        </span>
                      );
                    })}
                  </span>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
