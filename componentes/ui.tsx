import Link from 'next/link';
import {AlertTriangle, Check, Clock3, OctagonAlert, type LucideIcon} from 'lucide-react';
import type {Franja as DatosFranja} from '@/nucleo/consultas.ts';
import type {Nivel} from '@/nucleo/semaforo.ts';
import {dia, horaLocal} from '@/lib/fechas.ts';

export const NIVEL: Record<Nivel, {texto: string; celda: string; suave: string; Icono: LucideIcon}> = {
  verde: {texto: 'En orden', celda: 'bg-verde text-white', suave: 'bg-verde-suave text-verde', Icono: Check},
  amarillo: {texto: 'Pendiente', celda: 'bg-amarillo text-tinta', suave: 'bg-amarillo-suave text-amarillo-tinta', Icono: Clock3},
  naranja: {texto: 'Atención', celda: 'bg-naranja text-tinta', suave: 'bg-naranja-suave text-naranja-tinta', Icono: AlertTriangle},
  rojo: {texto: 'Riesgo', celda: 'bg-rojo text-white', suave: 'bg-rojo-suave text-rojo', Icono: OctagonAlert},
};

export function Marca({nivel, texto}: {nivel: Nivel; texto?: string}) {
  const n = NIVEL[nivel];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded px-2 py-0.5 text-sm font-bold whitespace-nowrap ${n.suave}`}>
      <n.Icono size={14} strokeWidth={2.5} aria-hidden />
      {texto ?? n.texto}
    </span>
  );
}

export function Aviso({aviso}: {aviso: {ok: boolean; texto: string} | null}) {
  return (
    <div aria-live="polite">
      {aviso && <p className={`mt-3 rounded-md px-3 py-2 text-sm ${aviso.ok ? 'bg-verde-suave text-verde' : 'bg-rojo-suave text-rojo'}`}>{aviso.texto}</p>}
    </div>
  );
}

/** La franja de vuelo: estado · hora · evento · cantidad · áreas. Siempre en ese orden. */
export function Franja({f, ahora, zona, cantidad, href}: {f: DatosFranja; ahora: Date; zona: string; cantidad: string; href: string}) {
  const tentativa = f.estado === 'tentativa';
  const n = NIVEL[f.nivel];
  return (
    <li className="hoja overflow-hidden">
      <Link
        href={href}
        className="grid grid-cols-[3.25rem_1fr] transition-colors hover:bg-[#f7f9fb] md:grid-cols-[3.25rem_7.5rem_minmax(0,1fr)_6rem_minmax(14rem,22rem)]"
      >
        <span className={`row-span-4 flex items-center justify-center md:row-span-1 ${tentativa ? 'bg-[#dfe6ed] text-tinta-2' : n.celda}`}>
          {tentativa ? <Clock3 size={22} aria-hidden /> : <n.Icono size={22} strokeWidth={2.5} aria-hidden />}
          <span className="sr-only">{tentativa ? 'Sin confirmar' : n.texto}</span>
        </span>
        <span className="flex items-baseline gap-2 px-4 pt-3 md:block md:border-r md:border-linea md:py-3">
          <span className="text-lg leading-tight font-bold">{horaLocal(f.inicio, zona)}</span>
          <span className="text-sm text-tinta-2 first-letter:uppercase md:block">{dia(f.inicio, ahora, zona)}</span>
        </span>
        <span className="min-w-0 px-4 md:border-r md:border-linea md:py-3">
          <span className="block font-bold">{f.titulo}</span>
          <span className="block text-sm text-tinta-2">{f.recursos.join(' y ')}</span>
          {tentativa && f.expiraEn && <span className="block text-sm text-tinta-2">Sin confirmar. Se libera {dia(f.expiraEn, ahora, zona)} a las {horaLocal(f.expiraEn, zona)}</span>}
          {f.motivo && <span className="mt-0.5 block text-sm font-bold">{f.motivo}</span>}
        </span>
        <span className="px-4 text-sm text-tinta-2 md:border-r md:border-linea md:py-3">
          <span className="font-bold text-tinta md:block md:text-lg md:leading-tight">{f.cantidad}</span> {cantidad.toLowerCase()}
        </span>
        <span className="flex flex-wrap content-center gap-1.5 px-4 pt-2 pb-3 md:py-3">
          {f.areas.map((a) => (
            <span key={a.nombre} className={`rounded px-2 py-0.5 text-sm ${NIVEL[a.nivel].suave} ${a.nivel === 'verde' && a.hechas < a.total ? '!bg-[#eef2f6] !text-tinta-2' : ''}`}>
              {a.nombre} <b>{a.hechas}/{a.total}</b>
            </span>
          ))}
        </span>
      </Link>
    </li>
  );
}

export function Vacio({titulo, children}: {titulo: string; children?: React.ReactNode}) {
  return (
    <div className="rounded-lg border border-dashed border-[#aab7c4] px-5 py-6">
      <p className="font-bold">{titulo}</p>
      {children && <div className="mt-1 text-tinta-2">{children}</div>}
    </div>
  );
}
