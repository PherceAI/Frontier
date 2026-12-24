interface Tramo {
  /** Cuántas unidades del total. */
  n: number;
  color: string;
}

/** Un medidor de media vuelta. Lo lleno está hecho y lo rayado falta. */
export function Medidor({tramos, total, children, className = ''}: {tramos: Tramo[]; total: number; children: React.ReactNode; className?: string}) {
  const visibles = tramos.filter((t) => t.n > 0);
  let desde = 0;
  return (
    <div className={`relative ${className}`}>
      <svg viewBox="0 0 200 108" className="block w-full" aria-hidden>
        <defs><pattern id="rayado" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="var(--vacio, #edf2ee)" /><rect width="1.800" height="6" fill="var(--raya, #bfd0c6)" /></pattern></defs>
        <path d="M16 100a84 84 0 0 1 168 0" fill="none" stroke="url(#rayado)" strokeWidth="24" />
        {visibles.map((t) => {
          const largo = (t.n / total) * 100;
          const inicio = desde;
          desde += largo;
          return <path key={t.color} className="arco" d="M16 100a84 84 0 0 1 168 0" fill="none" stroke={t.color} strokeWidth="24" pathLength="100" strokeDasharray={`${Math.max(0.5, largo - (desde < 99.5 ? 1.2 : 0))} 100`} strokeDashoffset={-inicio} />;
        })}
      </svg>
      <div className="absolute inset-x-0 bottom-0 text-center">{children}</div>
    </div>
  );
}

/** Una barra ancha: lo lleno ya está y lo rayado falta. */
export function Barra({parte, color = 'bg-marca', className = 'h-2'}: {parte: number; color?: string; className?: string}) {
  return (
    <span className={`rayado block overflow-hidden rounded-full bg-(--vacio,#edf2ee) ${className}`} aria-hidden>
      <span className={`crece block h-full rounded-full ${color}`} style={{width: `${Math.max(0, Math.min(1, parte)) * 100}%`}} />
    </span>
  );
}
