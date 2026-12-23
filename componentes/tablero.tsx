/** Una superficie blanca con lo que está ocurriendo. */
export function Tablero({children, className = ''}: {children: React.ReactNode; className?: string}) {
  return <section className={`hoja overflow-hidden ${className}`}>{children}</section>;
}

/** La superficie protagonista: una sola por pantalla, para lo que hay que mirar primero. Al fondo, el barrido de una torre de control. */
export function Protagonista({children, className = ''}: {children: React.ReactNode; className?: string}) {
  return (
    <section className={`hondo rounded-3xl ${className}`}>
      <svg viewBox="0 0 400 400" className="pointer-events-none absolute -top-40 -right-32 -z-10 size-[26rem] text-white" fill="none" stroke="currentColor" aria-hidden>
        {[60, 100, 140, 180].map((r, i) => <circle key={r} cx="200" cy="200" r={r} strokeWidth="1" opacity={0.16 - i * 0.03} />)}
      </svg>
      {children}
    </section>
  );
}
