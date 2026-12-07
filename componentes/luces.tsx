import type {Nivel} from '@/nucleo/semaforo.ts';
import type {Luz} from '@/nucleo/consultas.ts';

const NOMBRE: Record<'hecha' | 'activa' | 'luego' | Exclude<Nivel, 'verde'>, string> = {
  hecha: 'lista', activa: 'en marcha', luego: 'para más adelante', amarillo: 'por revisar', naranja: 'trabada o atrasada', rojo: 'en riesgo',
};

/** Azul si está lista, aro si toca ahora, apagada si aún no toca. Solo se pone de color lo que necesita atención. */
export function luzDe(l: Luz): keyof typeof NOMBRE {
  if (l.estado === 'verificada') return 'hecha';
  if (l.nivel === 'rojo' || l.nivel === 'naranja') return l.nivel;
  if (l.estado === 'reconfirmar' || l.trabada) return 'amarillo';
  return l.nivel === 'amarillo' ? 'activa' : 'luego';
}

/** Una luz por tarea. Se entiende de lejos cuánto va y dónde está el problema. */
export function Luces({luces, desde = 0, className = ''}: {luces: Luz[]; desde?: number; className?: string}) {
  const hechas = luces.filter((l) => l.estado === 'verificada').length;
  return (
    <span className={`flex flex-wrap items-center gap-[5px] ${className}`}>
      <span className="sr-only">{hechas} de {luces.length} listas</span>
      {luces.map((l, i) => <span key={l.id} title={`${l.titulo}: ${NOMBRE[luzDe(l)]}`} className={`foco foco-${luzDe(l)}`} style={{'--i': desde + i} as React.CSSProperties} aria-hidden />)}
    </span>
  );
}
