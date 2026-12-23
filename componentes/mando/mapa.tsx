import type {Luz} from '@/nucleo/consultas.ts';
import {IconoArea, tono} from '../area.tsx';
import type {EstadoLuz} from '../estado.tsx';
import {UserCircleDashedIcon} from '../iconos.ts';
import {Luces, luzDe} from '../luces.tsx';
import {Avatar} from '../ui.tsx';

export interface Celda {
  clave: string;
  nombre: string;
  enTurno: string[];
  /** Lo que decide cómo está ahora. */
  luces: Luz[];
  /** Todo lo que lleva entre manos, hecho y por hacer. */
  marcas: Luz[];
  /** Con una reserva elegida: esta área no participa. */
  ajeno: boolean;
}

const PESO: EstadoLuz[] = ['vacio', 'hecha', 'luego', 'activa', 'amarillo', 'naranja', 'rojo'];
/** Un área está como su tarea que más urge. */
export const peorDe = (luces: Luz[]): EstadoLuz => luces.map(luzDe).reduce<EstadoLuz>((peor, l) => (PESO.indexOf(l) > PESO.indexOf(peor) ? l : peor), 'vacio');
export const avanceDe = (luces: {estado: string}[]) => (luces.length ? luces.filter((l) => l.estado === 'verificada').length / luces.length : 0);
export const faltante = (l: Luz) => (l.estado === 'bloqueada' && l.requerida !== null && l.contada !== null ? l.requerida - l.contada : null);

const LETRA: Record<EstadoLuz, string> = {
  vacio: 'text-tinta-3', luego: 'text-tinta-2', activa: 'text-tinta', hecha: 'text-tinta-2', amarillo: 'text-amarillo-tinta', naranja: 'font-medium text-naranja-tinta', rojo: 'font-medium text-rojo-tinta',
};

/** Lo que pasa en el área, en dos o tres palabras. */
function resumen(luces: Luz[], luz: EstadoLuz): string {
  if (luz === 'naranja' || luz === 'rojo') {
    const mal = luces.filter((l) => ['naranja', 'rojo'].includes(luzDe(l)));
    const trabada = mal.find((l) => l.estado === 'bloqueada');
    return trabada?.motivo ?? `${mal.length} ${mal.length === 1 ? 'atrasada' : 'atrasadas'}`;
  }
  if (luz === 'amarillo' && luces.some((l) => l.callada)) return luces.some((l) => l.callada && !l.quien) ? 'Sin encargado' : 'Sin respuesta';
  return {vacio: 'Sin tareas', luego: 'Programada', activa: 'En marcha', hecha: 'Completa', amarillo: 'Por revisar'}[luz];
}

/** Todas las áreas trabajando a la vez. Cada tarjeta dice cómo va, cuánto lleva y quién está; se tiñe solo si necesita a alguien. */
export function Mapa({celdas, elegida, alElegir, children, className = ''}: {celdas: Celda[]; elegida: string | null; alElegir: (clave: string) => void; children?: React.ReactNode; className?: string}) {
  return (
    <div className={`grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 ${className}`} role="group" aria-label="Áreas">
      {celdas.map((c) => {
        const luz = peorDe(c.luces);
        const sola = !c.enTurno.length && !c.ajeno && ['activa', 'amarillo', 'naranja', 'rojo'].includes(luz);
        return (
          <button key={c.clave} type="button" onClick={() => alElegir(c.clave)} aria-pressed={elegida === c.clave} data-luz={luz} data-ajeno={c.ajeno || undefined} style={tono(c.clave)} className="tono celda flex h-[6.75rem] min-w-0 flex-col p-3.5 text-left">
            <span className="flex w-full items-center gap-2 sm:gap-2.5">
              <IconoArea clave={c.clave} className="size-7 sm:size-9" />
              <span className="min-w-0 flex-1">
                <span className="block truncate leading-tight font-medium">{c.nombre}</span>
                <span className={`mt-0.5 block truncate text-[0.8125rem] leading-tight ${LETRA[luz]}`}>{c.ajeno ? 'No participa' : resumen(c.luces, luz)}</span>
              </span>
            </span>
            <span className="mt-auto flex h-7 w-full items-center justify-between gap-2">
              <Luces luces={c.marcas.slice(0, 14)} className="focos-grandes min-w-0 !flex-nowrap overflow-hidden" />
              <span className="flex shrink-0 -space-x-1.5" aria-label={c.enTurno.length ? `En turno: ${c.enTurno.join(', ')}` : 'Nadie en turno'} role="img">
                {c.enTurno.slice(0, 2).map((n) => <Avatar key={n} nombre={n} className="size-7 border-2 border-papel text-[0.6875rem]" />)}
                {sola && <span title="Nadie en turno"><UserCircleDashedIcon size={26} className="text-naranja" aria-hidden /></span>}
              </span>
            </span>
          </button>
        );
      })}
      {children}
    </div>
  );
}
