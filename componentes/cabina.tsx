/** Las luces de aproximación de una pista, en perspectiva. El destello corre hacia el fondo: la Torre está guiando. */
export function Aproximacion({className = ''}: {className?: string}) {
  const filas = Array.from({length: 13}, (_, i) => {
    const k = 0.83 ** i;
    return {i, y: 60 + 470 * k, abre: 330 * k, r: 1.1 + 7 * k};
  });
  return (
    <svg viewBox="0 0 800 540" className={`pointer-events-none absolute ${className}`} aria-hidden>
      {filas.map(({i, y, abre, r}) => (
        <g key={i} fill="#cfdcff" className="destello" style={{'--i': i} as React.CSSProperties}>
          <circle cx={400 - abre} cy={y} r={r * 0.72} /><circle cx={400 + abre} cy={y} r={r * 0.72} />
          <rect x={400 - r * 1.7} y={y - r / 2} width={r * 3.4} height={r} rx={r / 2} fill="#fff" />
        </g>
      ))}
    </svg>
  );
}

/** El panel de lo que está vivo. Todo lo demás en la pantalla es papel blanco. */
export function Cabina({children, className = ''}: {children: React.ReactNode; className?: string}) {
  return (
    <section className={`noche relative isolate overflow-hidden rounded-[32px] cabina shadow-[inset_0_1px_0_rgb(255_255_255/0.22),0_0_0_6px_rgb(255_255_255/0.5),0_0_0_7px_rgb(12_30_92/0.07),0_40px_70px_-40px_rgb(10_30_110/0.8)] ${className}`}>
      {children}
    </section>
  );
}
