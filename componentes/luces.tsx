import type {Nivel} from '@/nucleo/semaforo.ts';
import type {Luz} from '@/nucleo/consultas.ts';

const NOMBRE: Record<'hecha' | 'activa' | 'luego' | Exclude<Nivel, 'verde'>, string> = {
  hecha: 'lista', activa: 'en marcha', luego: 'para más adelante', amarillo: 'por atender', naranja: 'trabada o atrasada', rojo: 'en riesgo',
};

/** Llena si está lista, a medias si toca ahora, rayada si aún no toca. En color cálido solo lo que necesita atención. */
export function luzDe(l: Pick<Luz, 'estado' | 'nivel' | 'trabada'> & {callada?: boolean}): keyof typeof NOMBRE {
  if (l.estado === 'verificada') return 'hecha';
  if (l.nivel === 'rojo' || l.nivel === 'naranja') return l.nivel;
  if (l.estado === 'reconfirmar' || l.trabada || l.callada) return 'amarillo';
  return l.nivel === 'amarillo' ? 'activa' : 'luego';
}

/** Una cápsula por tarea. Se entiende de lejos cuánto va y dónde está el problema. */
export function Luces({luces, className = ''}: {luces: (Pick<Luz, 'id' | 'titulo' | 'estado' | 'nivel' | 'trabada'> & {callada?: boolean})[]; className?: string}) {
  const hechas = luces.filter((l) => l.estado === 'verificada').length;
  return (
    <span className={`flex flex-wrap items-center gap-[3px] ${className}`}>
      <span className="sr-only">{hechas} de {luces.length} listas</span>
      {luces.map((l) => <span key={l.id} title={`${l.titulo}: ${NOMBRE[luzDe(l)]}`} className={`foco foco-${luzDe(l)}`} aria-hidden />)}
    </span>
  );
}
