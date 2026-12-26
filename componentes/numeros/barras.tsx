'use client';

import {useState, type PointerEvent} from 'react';

export interface Dia {dia: string; /** «vie 4 dic». */ etiqueta: string; /** Null: ese día no se sabe. */ valor: number | null; texto: string; /** De la última semana. */ reciente: boolean}

/** Una barra por día. Las de la última semana resaltan; las anteriores están para comparar. Un hueco es un día que nadie contó. */
export function Barras({dias, siempre, alerta = false, alto = 'h-24'}: {dias: Dia[]; siempre: {valor: number; texto: string} | null; /** La última semana necesita que alguien la mire. */ alerta?: boolean; alto?: string}) {
  const [cual, setCual] = useState<number | null>(null);
  const tope = Math.max(siempre?.valor ?? 0, ...dias.map((d) => d.valor ?? 0)) || 1;
  const buscar = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setCual(Math.max(0, Math.min(dias.length - 1, Math.floor(((e.clientX - r.left) / r.width) * dias.length))));
  };
  const d = cual === null ? null : dias[cual];
  return (
    <div>
      <p className="mb-2 flex h-5 items-center justify-between gap-3 text-[0.8125rem] text-tinta-2" aria-hidden>
        {d ? <span className="text-tinta"><span className="font-medium">{d.valor === null ? 'Sin datos' : d.texto}</span>, {d.etiqueta}</span> : (
          <>
            <span className="flex items-center gap-1.5"><i className={`size-2 rounded-[2px] ${alerta ? 'bg-marca' : 'bg-tinta'}`} />Última semana</span>
            {siempre && <span className="flex items-center gap-1.5"><i className="w-3.5 border-t-[1.5px] border-dashed border-tinta-2" />Lo de siempre, {siempre.texto}</span>}
          </>
        )}
      </p>
      <div className={`relative flex touch-pan-y items-end gap-0.5 border-b border-linea-2 ${alto}`} onPointerMove={buscar} onPointerDown={buscar} onPointerLeave={() => setCual(null)} aria-hidden>
        {dias.map((x, i) => (
          <span key={x.dia} className={`flex h-full min-w-0 flex-1 items-end rounded-t-[3px] ${cual === i ? 'bg-gris' : ''}`}>
            {x.valor !== null && <i className={`block w-full rounded-t-[3px] ${x.reciente ? (alerta ? 'bg-marca' : 'bg-tinta') : 'bg-antes'}`} style={{height: `max(${(x.valor / tope) * 100}%, 2px)`}} />}
          </span>
        ))}
        {siempre && <span className="pointer-events-none absolute inset-x-0 border-t-[1.5px] border-dashed border-tinta-2" style={{bottom: `${(siempre.valor / tope) * 100}%`}} />}
      </div>
      <p className="mt-1 flex justify-between text-xs text-tinta-3" aria-hidden><span>{dias[0]?.etiqueta}</span><span>{dias.at(-1)?.etiqueta}</span></p>
    </div>
  );
}

/** El mismo dibujo, chico: para ver de un vistazo si sube, baja o sigue igual. */
export function Mini({dias}: {dias: Dia[]}) {
  const tope = Math.max(...dias.map((d) => d.valor ?? 0)) || 1;
  return <span className="flex h-7 w-[5.5rem] shrink-0 items-end gap-px" aria-hidden>{dias.map((d) => <i key={d.dia} className={`block flex-1 ${d.reciente ? 'bg-tinta' : 'bg-antes'}`} style={{height: d.valor === null ? 0 : `max(${(d.valor / tope) * 100}%, 1px)`}} />)}</span>;
}

/** Los mismos días, escritos: del más nuevo al más viejo. */
export function Tabla({dias, titulo}: {dias: Dia[]; titulo: string}) {
  return (
    <table className="w-full text-[0.8125rem]">
      <caption className="sr-only">{titulo}, día por día</caption>
      <thead className="sr-only"><tr><th>Día</th><th>Cuánto</th></tr></thead>
      <tbody className="divide-y divide-linea">{[...dias].reverse().filter((d) => d.valor !== null).map((d) => <tr key={d.dia}><td className="py-1.5 text-tinta-2 first-letter:uppercase">{d.etiqueta}</td><td className="py-1.5 text-right font-medium">{d.texto}</td></tr>)}</tbody>
    </table>
  );
}

/** Dos medias, una sobre otra: los días en que pasa algo y los demás. */
export function Dos({compara, alerta}: {compara: {nombre: string; valor: number; texto: string; dias: number}[]; alerta: boolean}) {
  const tope = Math.max(...compara.map((c) => c.valor)) || 1;
  return (
    <dl className="grid gap-3">
      {compara.map((c, i) => (
        <div key={c.nombre}>
          <dt className="mb-1 text-[0.8125rem] text-pretty text-tinta-2 first-letter:uppercase">{c.nombre}, {c.dias} {c.dias === 1 ? 'día' : 'días'}</dt>
          <dd className="flex items-center gap-2.5">
            <i className={`crece block h-4 shrink-0 rounded-r-[4px] ${i ? 'bg-antes' : alerta ? 'bg-marca' : 'bg-tinta'}`} style={{width: `max((100% - 6.5rem) * ${c.valor / tope}, 2px)`}} aria-hidden />
            <span className="font-medium">{c.texto}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}
