import type {Nivel} from '@/nucleo/semaforo.ts';
import {BellRingingIcon, CheckCircleIcon, ClockCountdownIcon, WarningIcon, type Icon} from './iconos.ts';

export const NIVEL: Record<Nivel, {texto: string; punto: string; suave: string; tinta: string; Icono: Icon; fondo: string}> = {
  verde: {texto: 'En orden', punto: 'bg-verde', suave: 'bg-verde-suave text-verde-tinta', tinta: 'text-verde-tinta', Icono: CheckCircleIcon, fondo: 'linear-gradient(160deg,#4fd493,#178a52)'},
  amarillo: {texto: 'En marcha', punto: 'bg-amarillo', suave: 'bg-amarillo-suave text-amarillo-tinta', tinta: 'text-amarillo-tinta', Icono: ClockCountdownIcon, fondo: 'linear-gradient(160deg,#ffc53a,#cf8600)'},
  naranja: {texto: 'Atención', punto: 'bg-naranja', suave: 'bg-naranja-suave text-naranja-tinta', tinta: 'text-naranja-tinta', Icono: BellRingingIcon, fondo: 'linear-gradient(160deg,#ff9a5c,#dc5510)'},
  rojo: {texto: 'Riesgo', punto: 'bg-rojo', suave: 'bg-rojo-suave text-rojo-tinta', tinta: 'text-rojo-tinta', Icono: WarningIcon, fondo: 'linear-gradient(160deg,#ff7378,#cb2630)'},
};

export function IconoNivel({nivel, className = 'size-10', tamano = 21}: {nivel: Nivel; className?: string; tamano?: number}) {
  const {Icono, fondo} = NIVEL[nivel];
  return (
    <span className={`flex shrink-0 items-center justify-center rounded-[32%] text-white ${className}`} aria-hidden
      style={{background: fondo, boxShadow: 'inset 0 1px 0 rgb(255 255 255 / 0.5), inset 0 -1px 0 rgb(0 0 0 / 0.15), 0 8px 14px -8px rgb(12 30 92 / 0.6)'}}>
      <Icono size={tamano} weight="fill" />
    </span>
  );
}

/** `claro` es para ponerlo sobre la cabina. */
export function Logo({className = 'size-9', claro = false}: {className?: string; claro?: boolean}) {
  const trazo = claro ? '#1a4ae0' : '#fff';
  return (
    <svg viewBox="0 0 512 512" className={`shrink-0 rounded-[32%] ${className}`} style={{background: claro ? '#fff' : 'linear-gradient(160deg, #5584ff, #1239c4)'}} aria-hidden>
      <circle cx="256" cy="122" r="26" fill={claro ? '#23a566' : '#6ff0b0'} />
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
      {aviso && <p className={`entra mt-3 rounded-2xl px-4 py-3 text-sm font-medium ${aviso.ok ? 'bg-verde-suave text-verde-tinta' : 'bg-rojo-suave text-rojo-tinta'}`}>{aviso.texto}</p>}
    </div>
  );
}

export function Encabezado({titulo, detalle, children}: {titulo: string; detalle?: React.ReactNode; children?: React.ReactNode}) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-[2rem] tracking-[-0.038em] sm:text-[2.5rem]">{titulo}</h1>
        {detalle && <p className="mt-1 text-tinta-2 first-letter:uppercase">{detalle}</p>}
      </div>
      {children}
    </div>
  );
}

const TONOS = ['#5b8cff,#1c49e0', '#a48bff,#5b35e0', '#3fc9e0,#0b7d9c', '#ff82ba,#c92c7d', '#7f95cb,#3a4d86'];

/** Cada persona conserva siempre su mismo color. */
export function Avatar({nombre, className = 'size-10 text-sm'}: {nombre: string; className?: string}) {
  const letras = nombre.split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
  const tono = TONOS[[...nombre].reduce((n, l) => (n * 7 + l.charCodeAt(0)) % 997, 0) % TONOS.length];
  return <span aria-hidden title={nombre} className={`flex shrink-0 items-center justify-center rounded-full font-semibold text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.45)] ${className}`} style={{background: `linear-gradient(160deg, ${tono})`}}>{letras}</span>;
}

export function Vacio({titulo, children}: {titulo: string; children?: React.ReactNode}) {
  return (
    <div className="hoja px-6 py-10 text-center">
      <p className="text-xl font-semibold tracking-[-0.025em]">{titulo}</p>
      {children && <div className="mx-auto mt-1 max-w-sm text-tinta-2">{children}</div>}
    </div>
  );
}
