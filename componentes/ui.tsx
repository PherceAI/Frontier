import Link from 'next/link';
import {BellRing, ChevronRight, CircleCheckBig, Clock, TriangleAlert, type LucideIcon} from 'lucide-react';
import type {Franja} from '@/nucleo/consultas.ts';
import type {Nivel} from '@/nucleo/semaforo.ts';
import {dia, horario, partesDia} from '@/lib/fechas.ts';
import {IconoArea} from './area.tsx';

export const NIVEL: Record<Nivel, {texto: string; punto: string; suave: string; tinta: string; Icono: LucideIcon; icono: string}> = {
  verde: {texto: 'En orden', punto: 'bg-verde', suave: 'bg-verde-suave text-verde-tinta', tinta: 'text-verde-tinta', Icono: CircleCheckBig, icono: 'text-verde'},
  amarillo: {texto: 'Pendiente', punto: 'bg-amarillo', suave: 'bg-amarillo-suave text-amarillo-tinta', tinta: 'text-amarillo-tinta', Icono: Clock, icono: 'text-[#c07f00]'},
  naranja: {texto: 'Atención', punto: 'bg-naranja', suave: 'bg-naranja-suave text-naranja-tinta', tinta: 'text-naranja-tinta', Icono: BellRing, icono: 'text-[#e05a12]'},
  rojo: {texto: 'Riesgo', punto: 'bg-rojo', suave: 'bg-rojo-suave text-rojo-tinta', tinta: 'text-rojo-tinta', Icono: TriangleAlert, icono: 'text-rojo'},
};

/** `claro` es para ponerlo sobre el panel azul. */
export function Logo({className = 'size-9', claro = false}: {className?: string; claro?: boolean}) {
  const trazo = claro ? '#1a4ae0' : '#fff';
  return (
    <svg viewBox="0 0 512 512" className={`shrink-0 rounded-[28%] ${className}`} aria-hidden>
      <rect width="512" height="512" fill={claro ? '#fff' : '#1a4ae0'} /><circle cx="256" cy="122" r="26" fill={claro ? '#23a566' : '#6ff0b0'} />
      <rect x="112" y="172" width="288" height="84" rx="32" fill={trazo} /><rect x="214" y="274" width="84" height="132" rx="32" fill={trazo} />
    </svg>
  );
}

export function Marca({nivel, texto}: {nivel: Nivel | null; texto?: string}) {
  const n = nivel && NIVEL[nivel];
  return (
    <span className={`pastilla ${n ? n.suave : 'bg-suave text-tinta-2'}`}>
      <span className={`size-1.5 rounded-full ${n ? n.punto : 'bg-[#98a4c0]'}`} aria-hidden />
      {texto ?? n?.texto}
    </span>
  );
}

export function Aviso({aviso}: {aviso: {ok: boolean; texto: string} | null}) {
  return (
    <div aria-live="polite">
      {aviso && <p className={`entra mt-3 rounded-xl px-4 py-3 text-sm ${aviso.ok ? 'bg-verde-suave text-verde-tinta' : 'bg-rojo-suave text-rojo-tinta'}`}>{aviso.texto}</p>}
    </div>
  );
}

export function Encabezado({titulo, detalle, children}: {titulo: string; detalle?: React.ReactNode; children?: React.ReactNode}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-[1.75rem] tracking-[-0.032em] sm:text-[2rem]">{titulo}</h1>
        {detalle && <p className="mt-1 text-tinta-2 first-letter:uppercase">{detalle}</p>}
      </div>
      {children}
    </div>
  );
}

const TONOS = ['bg-azul-suave text-azul', 'bg-[#f1ebff] text-[#6633cf]', 'bg-[#e2f5fa] text-[#0a6a84]', 'bg-[#fdebf6] text-[#a81f78]', 'bg-[#e7ecf6] text-[#34446b]'];

/** Cada persona conserva siempre su mismo color. */
export function Avatar({nombre, className = ''}: {nombre: string; className?: string}) {
  const letras = nombre.split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
  const tono = TONOS[[...nombre].reduce((n, l) => (n * 7 + l.charCodeAt(0)) % 997, 0) % TONOS.length];
  return <span aria-hidden className={`flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${tono} ${className}`}>{letras}</span>;
}

/** Cuánto va hecho, en una línea. */
export function Avance({hechas, total}: {hechas: number; total: number}) {
  return (
    <span className="block">
      <span className="block text-sm text-tinta-2"><span className="font-medium text-tinta">{hechas}</span> de {total} listas</span>
      <span className="mt-1.5 block h-1 overflow-hidden rounded-full bg-[#e0e7f5]" aria-hidden>
        <span className={`block h-full rounded-full ${hechas === total ? 'bg-verde' : 'bg-azul'}`} style={{width: `${total ? (hechas / total) * 100 : 0}%`}} />
      </span>
    </span>
  );
}

/** El día como una hoja de calendario pequeña. */
export function Dia({fecha, zona}: {fecha: Date; zona: string}) {
  const p = partesDia(fecha, zona);
  return (
    <span className="flex size-14 shrink-0 flex-col items-center justify-center rounded-2xl bg-azul-suave text-azul" aria-hidden>
      <span className="text-[0.75rem] leading-none">{p.semana}</span>
      <span className="mt-1 text-xl leading-none font-semibold tracking-[-0.03em]">{p.numero}</span>
    </span>
  );
}

/** Las áreas de un evento de un vistazo: quién terminó y a quién le falta. */
function FilaAreas({areas}: {areas: Franja['areas']}) {
  return (
    <span className="flex flex-wrap gap-2">
      {areas.map((a) => {
        const lista = a.hechas === a.total;
        return (
          <span key={a.clave} className="relative" title={`${a.nombre}: ${a.hechas} de ${a.total}`}>
            <IconoArea clave={a.clave} className="size-8 rounded-[10px]" tamano={16} />
            {(lista || a.nivel !== 'verde') && <span className={`absolute -top-0.5 -right-0.5 size-2.5 rounded-full ring-2 ring-papel ${lista ? 'bg-verde' : NIVEL[a.nivel].punto}`} aria-hidden />}
            <span className="sr-only">{a.nombre}: {a.hechas} de {a.total}. </span>
          </span>
        );
      })}
    </span>
  );
}

/** Una fila por evento: cuándo, qué, cuánto va y cómo está. Siempre en ese orden. */
export function FilaEvento({f, ahora, zona, cantidad}: {f: Franja; ahora: Date; zona: string; cantidad: string}) {
  const tentativa = f.estado === 'tentativa';
  const total = f.areas.reduce((s, a) => s + a.total, 0);
  return (
    <li>
      <Link href={`/panel/eventos/${f.id}`}
        className="group grid grid-cols-[3.5rem_minmax(0,1fr)] items-start gap-x-4 gap-y-3 px-4 py-4 transition-colors hover:bg-[#f8faff] sm:px-5 md:grid-cols-[3.5rem_minmax(0,1fr)_7rem_7.5rem_1rem] md:items-center">
        <Dia fecha={f.inicio} zona={zona} />
        <span className="min-w-0">
          <span className="block font-semibold tracking-[-0.012em]">{f.titulo}</span>
          <span className="mt-0.5 block text-sm text-tinta-2"><span className="inline-block first-letter:uppercase">{dia(f.inicio, ahora, zona)}</span>, {horario(f.inicio, f.fin, zona)}</span>
          <span className="block text-sm text-tinta-2">{f.recursos.join(' y ')}, {f.cantidad} {cantidad.toLowerCase()}</span>
          {f.motivo && <span className={`mt-1 block text-sm font-medium ${NIVEL[f.nivel].tinta}`}>{f.motivo}</span>}
          {f.areas.length > 0 && <span className="mt-2.5 block"><FilaAreas areas={f.areas} /></span>}
        </span>
        <span className="col-start-2 flex items-end justify-between gap-4 md:contents">
          <span className="w-28 md:w-auto">{total > 0 && <Avance hechas={f.areas.reduce((s, a) => s + a.hechas, 0)} total={total} />}</span>
          <span className="md:justify-self-end">{tentativa ? <Marca nivel={null} texto="Sin confirmar" /> : <Marca nivel={f.nivel} />}</span>
        </span>
        <ChevronRight size={16} className="hidden text-[#98a4c0] transition-transform group-hover:translate-x-0.5 md:block" aria-hidden />
      </Link>
    </li>
  );
}

export function Vacio({titulo, children}: {titulo: string; children?: React.ReactNode}) {
  return (
    <div className="hoja px-6 py-10 text-center">
      <p className="text-lg font-semibold tracking-[-0.02em]">{titulo}</p>
      {children && <div className="mx-auto mt-1 max-w-sm text-tinta-2">{children}</div>}
    </div>
  );
}
