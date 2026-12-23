import type {Nivel} from '@/nucleo/semaforo.ts';
import {BellRingingIcon, CheckCircleIcon, ClockCountdownIcon, WarningIcon, type Icon} from './iconos.ts';

export const NIVEL: Record<Nivel, {texto: string; punto: string; suave: string; tinta: string; Icono: Icon}> = {
  verde: {texto: 'En orden', punto: 'bg-verde', suave: 'bg-verde-suave text-verde-tinta', tinta: 'text-verde-tinta', Icono: CheckCircleIcon},
  amarillo: {texto: 'En marcha', punto: 'bg-amarillo', suave: 'bg-amarillo-suave text-amarillo-tinta', tinta: 'text-amarillo-tinta', Icono: ClockCountdownIcon},
  naranja: {texto: 'Atención', punto: 'bg-naranja', suave: 'bg-naranja-suave text-naranja-tinta', tinta: 'text-naranja-tinta', Icono: BellRingingIcon},
  rojo: {texto: 'Riesgo', punto: 'bg-rojo', suave: 'bg-rojo-suave text-rojo-tinta', tinta: 'text-rojo-tinta', Icono: WarningIcon},
};

export function IconoNivel({nivel, className = 'size-8', tamano = 17}: {nivel: Nivel; className?: string; tamano?: number}) {
  const {Icono, suave} = NIVEL[nivel];
  return (
    <span className={`flex shrink-0 items-center justify-center rounded-xl ${suave} ${className}`} aria-hidden>
      <Icono size={tamano} weight="regular" />
    </span>
  );
}

export function Logo({className = 'size-7'}: {className?: string}) {
  return (
    <svg viewBox="0 0 512 512" className={`shrink-0 rounded-xl bg-bosque ${className}`} aria-hidden>
      <circle cx="256" cy="122" r="30" fill="#8fe6b6" /><rect x="112" y="172" width="288" height="76" rx="8" fill="#fff" /><rect x="218" y="266" width="76" height="140" rx="8" fill="#fff" />
    </svg>
  );
}

export function Marca({nivel, texto}: {nivel: Nivel | null; texto?: string}) {
  const n = nivel && NIVEL[nivel];
  return (
    <span className={`pastilla ${n ? n.suave : 'bg-suave text-tinta-2'}`}>
      <span className={`size-1.5 rounded-full ${n ? n.punto : 'bg-apagado'}`} aria-hidden />
      {texto ?? n?.texto}
    </span>
  );
}

export function Aviso({aviso}: {aviso: {ok: boolean; texto: string} | null}) {
  return (
    <div aria-live="polite">
      {aviso && <p className={`entra mt-3 rounded-2xl px-3 py-2 text-sm font-medium ${aviso.ok ? 'bg-verde-suave text-verde-tinta' : 'bg-rojo-suave text-rojo-tinta'}`}>{aviso.texto}</p>}
    </div>
  );
}

export function Encabezado({titulo, detalle, children}: {titulo: string; detalle?: React.ReactNode; children?: React.ReactNode}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-[1.75rem] font-medium tracking-[-0.03em]">{titulo}</h1>
        {detalle && <p className="mt-0.5 text-tinta-2 first-letter:uppercase">{detalle}</p>}
      </div>
      {children}
    </div>
  );
}

/** Los tonos fríos de la casa. A cada persona le toca siempre el mismo. */
const tonoDePersona = (nombre: string) => ({'--h': 120 + ([...nombre].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 997, 7) % 12) * 19}) as React.CSSProperties;

export function Avatar({nombre, className = 'size-8 text-xs'}: {nombre: string; className?: string}) {
  const letras = nombre.split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
  return <span aria-hidden title={nombre} style={tonoDePersona(nombre)} className={`tono flex shrink-0 items-center justify-center rounded-full bg-(--tono-medio) font-medium text-(--tono-tinta) ${className}`}>{letras}</span>;
}

export function Vacio({titulo, children}: {titulo: string; children?: React.ReactNode}) {
  return (
    <div className="hoja px-6 py-10 text-center">
      <p className="text-base font-semibold">{titulo}</p>
      {children && <div className="mx-auto mt-1 max-w-sm text-tinta-2">{children}</div>}
    </div>
  );
}
