import type {luzDe} from './luces.tsx';

export type EstadoLuz = ReturnType<typeof luzDe> | 'vacio';

export const TINTA: Record<EstadoLuz, string> = {
  vacio: 'text-apagado', luego: 'text-apagado', activa: 'text-marca', hecha: 'text-marca', amarillo: 'text-amarillo', naranja: 'text-naranja', rojo: 'text-rojo',
};

/** El estado como un reloj que se llena: punteado si falta para empezar, tarta según el avance, tilde al terminar y signo si algo lo frena. */
export function Estado({luz, avance = 0, tamano = 16, className = ''}: {luz: EstadoLuz; avance?: number; tamano?: number; className?: string}) {
  const lleno = luz === 'hecha' || luz === 'naranja' || luz === 'rojo';
  const r = 3;
  return (
    <svg viewBox="0 0 16 16" width={tamano} height={tamano} className={`shrink-0 ${TINTA[luz]} ${className}`} aria-hidden>
      <circle cx="8" cy="8" r="6.25" fill={lleno ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.5" strokeDasharray={luz === 'luego' || luz === 'vacio' ? '2.2 1.73' : undefined} />
      {luz === 'hecha' && <path d="m5.1 8.200 2 2 3.800-4.200" fill="none" stroke="var(--color-tilde)" strokeWidth="1.700" strokeLinecap="round" strokeLinejoin="round" />}
      {(luz === 'naranja' || luz === 'rojo') && <path d="M8 4.700v3.900M8 11.100v.1" fill="none" stroke="var(--color-tilde)" strokeWidth="1.700" strokeLinecap="round" />}
      {(luz === 'activa' || luz === 'amarillo') && avance > 0 && <circle cx="8" cy="8" r={r} fill="none" stroke="currentColor" strokeWidth={r * 2 - 1} strokeDasharray={`${Math.min(1, avance) * 2 * Math.PI * r} 99`} transform="rotate(-90 8 8)" />}
    </svg>
  );
}
