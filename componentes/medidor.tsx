/** Una barra: lo lleno ya está y lo demás falta. */
export function Barra({parte, color = 'bg-tinta', className = 'h-2'}: {parte: number; color?: string; className?: string}) {
  return (
    <span className={`block overflow-hidden rounded-full bg-gris ${className}`} aria-hidden>
      <span className={`crece block h-full rounded-full ${color}`} style={{width: `${Math.max(0, Math.min(1, parte)) * 100}%`}} />
    </span>
  );
}
