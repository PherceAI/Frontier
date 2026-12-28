import type {Metadata} from 'next';
import Link from 'next/link';
import {Revision} from '@/componentes/cuenta.tsx';
import {Pases} from '@/componentes/pase.tsx';
import {BuildingsIcon} from '@/componentes/iconos.ts';
import {EnVivo} from '@/componentes/sala/envivo.tsx';
import {Juntas} from '@/componentes/sala/juntas.tsx';
import {Piloto} from '@/componentes/sala/piloto.tsx';
import {Sala} from '@/componentes/sala/sala.tsx';
import {Sentidos} from '@/componentes/sala/sentidos.tsx';
import {Vacio} from '@/componentes/ui.tsx';
import {Vivo} from '@/componentes/vivo.tsx';
import {empresaActual, parteActual, requerir} from '@/lib/auth/cookies.ts';
import {dinero} from '@/lib/dinero.ts';
import {dia, fechaLarga} from '@/lib/fechas.ts';
import {planoDeLaCasa} from '@/lib/plano.ts';
import {porCobrar} from '@/nucleo/consultas.ts';
import {cruzar, enFrase} from '@/nucleo/cruces.ts';
import {clasesDe} from '@/nucleo/reglas.ts';
import {crucesDe} from '@/rubros/index.ts';

export const metadata: Metadata = {title: 'Torre'};

const VIENEN = 5;

export default async function Torre() {
  const ctx = await requerir('gerencia', 'dueno');
  const [e, p, saldos] = await Promise.all([empresaActual(), parteActual(), porCobrar(ctx)]);
  const hallazgos = await cruzar(ctx, crucesDe(e.rubro));
  /** Con todo en orden, cuenta lo que conviene mirar con calma. */
  const conCalma = p.asuntos.length ? undefined : hallazgos.find((x) => x.estado === 'distinto' && x.bueno === false);
  const c = p.cuenta;
  const zona = p.zona;
  const vienen = p.eventos.filter((f) => f.fin > ctx.ahora);
  const cifras: [string, string, string?][] = [
    ['En turno', `${c.enTurno} de ${c.equipo}`], ['En curso', String(c.abiertas)], ['Atrasado', String(c.atrasadas), c.atrasadas ? 'text-naranja-tinta' : ''], ['Hecho hoy', String(c.hechas), ''],
  ];
  const deCifras = (
    <dl className="flex gap-x-7 gap-y-2 max-sm:grid max-sm:grid-cols-4 max-sm:gap-x-2">
      {cifras.map(([nombre, valor, color]) => <div key={nombre} className="flex flex-col-reverse justify-end sm:flex-row-reverse sm:items-baseline sm:gap-2"><dt className="text-[0.8125rem] text-tinta-2">{nombre}</dt><dd className={`text-xl leading-tight font-medium tracking-[-0.03em] ${color ?? ''}`}>{valor}</dd></div>)}
    </dl>
  );
  const cuando = <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.8125rem] text-tinta-2"><span className="first-letter:uppercase">{fechaLarga(ctx.ahora, zona)}</span><Revision en={e.revisadaEn} ahora={ctx.ahora} /></p>;
  const entrar = planoDeLaCasa().length > 0 && <Link href="/torre/mapa" className="boton boton-2"><BuildingsIcon size={17} aria-hidden /> Entrar a {e.nombre}</Link>;
  const oye = p.fuentes.filter((f) => f.estado === 'viva').length;
  const fijado: [string, string][] = [
    [e.vocabulario.operaciones, String(vienen.length)], ['Órdenes abiertas', String(p.ordenes.length)], ['Personas en turno', `${c.enTurno} de ${c.equipo}`],
    ...(p.fuentes.length ? [['Otras aplicaciones que contestan', `${oye} de ${p.fuentes.length}`] as [string, string]] : []),
  ];
  return (
    <div data-ancho>
      <Vivo />
      <div className="mb-3 flex items-center justify-between gap-x-6 max-lg:hidden">{cuando}<div className="flex items-center gap-7">{deCifras}{entrar}</div></div>
      <Sala zona={zona} cifras={<div className="grid gap-4">{entrar}{deCifras}{cuando}</div>} p={{saluda: p.saluda, dice: conCalma ? [...p.dice, enFrase(conCalma)] : p.dice, fijado, animo: p.animo, areas: p.areas, personas: p.personas, asuntos: p.asuntos, ahora: p.ahora, movimientos: p.reciente.slice(0, 14).map((r) => ({id: r.id, areaClave: r.areaClave, solo: r.solo}))}}
        partes={{
          aplicaciones: <><Sentidos fuentes={p.fuentes} ahora={ctx.ahora} /><Juntas hallazgos={hallazgos} /></>,
          vivo: <div className="grid grid-cols-1 gap-4"><Piloto piloto={p.piloto} sola={p.sola} /><EnVivo reciente={p.reciente} fuentes={p.fuentes} ahora={ctx.ahora} /></div>,
          agenda: (
            <div className="grid min-w-0 grid-cols-1 content-start gap-8">
              <section>
                <div className="mb-3 flex items-baseline justify-between gap-4"><h2 className="text-lg">Lo que viene</h2><Link href="/panel" className="enlace text-[0.8125rem]">{vienen.length > VIENEN ? `Ver los ${vienen.length}` : 'Ver en el tablero'}</Link></div>
                {vienen.length ? <Pases lista={vienen.slice(0, VIENEN)} ahora={ctx.ahora} zona={zona} cantidad={e.vocabulario.cantidad} clases={clasesDe(e.vocabulario)} /> : <Vacio titulo="Agenda libre">Lo que se reserve aparecerá aquí.</Vacio>}
              </section>
              {saldos.length > 0 && (
                <section>
                  <h2 className="mb-3 text-lg">Quién debe</h2>
                  <ul className="hoja divide-y divide-linea px-5 py-1">
                    {saldos.slice(0, VIENEN).map((x) => (
                      <li key={x.id}>
                        <Link href={`/panel/eventos/${x.id}`} className="flex items-start justify-between gap-4 py-3 hover:[&_b]:underline">
                          <span className="min-w-0"><b className="block leading-snug font-medium">{x.titulo}</b><span className={`block text-[0.8125rem] ${x.fin < ctx.ahora ? 'font-medium text-naranja-tinta' : 'text-tinta-2'}`}>{x.fin < ctx.ahora ? `Terminó ${dia(x.fin, ctx.ahora, zona)} y falta cobrar` : `Termina ${dia(x.fin, ctx.ahora, zona)}`}</span></span>
                          <span className="font-medium">{dinero(x.saldoCentavos)}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          ),
        }} />
    </div>
  );
}
