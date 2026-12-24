import {enumerar} from '@/lib/cambios.ts';
import {faltan} from '@/lib/fechas.ts';
import {hecho} from '@/lib/textos.ts';
import {esEncargo} from '@/nucleo/reglas.ts';
import type {Fuente} from '@/nucleo/fuentes.ts';
import type {Parte} from '@/nucleo/parte.ts';
import {Avatar} from '../ui.tsx';

const mayuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
interface Suceso {clave: string; en: Date; quien: string | null; texto: string; donde: string | null; color?: string}

/** Tantos minutos juntan los avisos seguidos de Torre en una sola línea: lo que hace la gente no se pierde entre ellos. */
const JUNTAR_MS = 15 * 60_000;

function contar(reciente: Parte['reciente']): Suceso[] {
  const lista: Suceso[] = [];
  let grupo: {suceso: Suceso; a: Set<string>; n: number} | null = null;
  for (const a of reciente) {
    const suelto: Suceso = {clave: `t${a.id}`, en: a.en, quien: a.solo && a.quien === 'Torre' ? null : a.quien, texto: hecho(a.accion, a.detalle), donde: a.operacion && !esEncargo(a) ? a.operacion : null};
    if (a.accion !== 'aviso_enviado') { grupo = null; lista.push(suelto); continue; }
    const para = (a.detalle.a ?? []) as string[];
    if (!grupo || grupo.suceso.en.getTime() - a.en.getTime() > JUNTAR_MS) { grupo = {suceso: suelto, a: new Set(para), n: 1}; lista.push(suelto); continue; }
    for (const p of para) grupo.a.add(p);
    grupo.n += 1;
    grupo.suceso.texto = `mandó ${grupo.n} avisos a ${enumerar([...grupo.a].map((p) => p.split(' ')[0]), 3)}`;
    grupo.suceso.donde = null;
  }
  return lista;
}

/** Lo que está pasando ahora mismo en toda la casa, también en las otras aplicaciones, en una sola línea de tiempo. */
export function EnVivo({reciente, fuentes, ahora, maximo = 9}: {reciente: Parte['reciente']; fuentes: Fuente[]; ahora: Date; maximo?: number}) {
  const aqui = contar(reciente);
  const alla: Suceso[] = fuentes.filter((f) => f.pulso).flatMap((f) => f.pulso!.hechos.map((h) => ({clave: `${f.clave}:${h.clave}`, en: new Date(h.en), quien: h.quien, texto: h.texto, donde: f.nombre, color: f.color})));
  const lista = [...aqui, ...alla].filter((x) => x.en <= ahora).sort((a, b) => b.en.getTime() - a.en.getTime()).slice(0, maximo);
  return (
    <section className="hoja p-5" aria-label="En vivo">
      <h2 className="flex items-center gap-2 text-base"><span className="size-2 rounded-full bg-verde" aria-hidden />En vivo</h2>
      {lista.length ? (
        <ol className="mt-4 grid grid-cols-1 gap-3.5">
          {lista.map((s) => (
            <li key={s.clave} className="llega flex gap-3">
              {s.quien ? <Avatar nombre={s.quien} className="size-7 text-[0.6875rem]" /> : (
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[#020705] ring-1 ring-marca-linea" aria-hidden>{s.color ? <span className="size-2.5 rounded-full" style={{background: s.color}} /> : <span className="flex gap-1"><i className="h-2 w-1 rounded-full bg-marca" /><i className="h-2 w-1 rounded-full bg-marca" /></span>}</span>
              )}
              <div className="min-w-0 flex-1 text-[0.8125rem] leading-snug">
                <p className="line-clamp-3">{s.quien ? <><span className="font-medium">{s.quien.split(' ')[0]}</span> {s.texto}</> : mayuscula(s.texto)}</p>
                <p className="mt-0.5 flex min-w-0 gap-1.5 text-tinta-3"><span className="shrink-0">{ahora.getTime() - s.en.getTime() < 60_000 ? 'ahora' : faltan(s.en, ahora)}</span>{s.donde && <span className="truncate">{s.donde}</span>}</p>
              </div>
            </li>
          ))}
        </ol>
      ) : <p className="mt-2 text-tinta-2">Todavía no ha pasado nada hoy.</p>}
    </section>
  );
}
