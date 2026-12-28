import {diaSemana, sumarDias} from '@/lib/fechas.ts';

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const SEMANA = [['L', 'lunes'], ['M', 'martes'], ['M', 'miércoles'], ['J', 'jueves'], ['V', 'viernes'], ['S', 'sábado'], ['D', 'domingo']];

export const mesDe = (fecha: string) => fecha.slice(0, 7);
export const nombreMes = (mes: string) => `${MESES[Number(mes.slice(5)) - 1]} ${mes.slice(0, 4)}`;
export function otroMes(mes: string, n: number) {
  const [a, m] = mes.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1 + n, 1)).toISOString().slice(0, 7);
}

/** Un mes para tocar. Un punto dice que ese día ya hay algo; quien lo usa decide qué pasa al tocarlo. */
export function Mes({mes, hoy, elegido, marcas, dia, antes, despues}: {
  mes: string; hoy: string; elegido?: string | null; marcas: Record<string, number>; antes: React.ReactNode; despues: React.ReactNode;
  dia: (fecha: string, props: {className: string; 'aria-label': string; 'aria-current'?: 'date'; 'data-elegido'?: true}, numero: React.ReactNode) => React.ReactNode;
}) {
  const primero = `${mes}-01`;
  const huecos = (diaSemana(primero) + 6) % 7;
  const cuantos = Number(sumarDias(`${otroMes(mes, 1)}-01`, -1).slice(8));
  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-2">{antes}<p className="text-lg font-medium" aria-live="polite">{nombreMes(mes)}</p>{despues}</div>
      <div className="grid grid-cols-7 text-center">
        {SEMANA.map(([letra, nombre], i) => <span key={i} className="pb-1 text-[0.8125rem] text-tinta-2"><span aria-hidden>{letra}</span><span className="sr-only">{nombre}</span></span>)}
        {Array.from({length: cuantos}, (_, i) => {
          const fecha = `${mes}-${String(i + 1).padStart(2, '0')}`;
          const n = marcas[fecha] ?? 0;
          return (
            <span key={fecha} style={i ? undefined : {gridColumnStart: huecos + 1}}>
              {dia(fecha, {
                className: `dia ${fecha < hoy ? 'text-tinta-3' : ''}`, 'aria-current': fecha === hoy ? 'date' : undefined, 'data-elegido': fecha === elegido || undefined,
                'aria-label': `${i + 1} de ${MESES[Number(mes.slice(5)) - 1].toLowerCase()}${n ? `, ${n} ${n === 1 ? 'evento' : 'eventos'}` : ''}`,
              }, <>{i + 1}<i aria-hidden data-hay={n || undefined} /></>)}
            </span>
          );
        })}
      </div>
    </div>
  );
}
