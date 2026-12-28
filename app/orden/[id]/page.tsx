import type {Metadata, Viewport} from 'next';
import {notFound} from 'next/navigation';
import {Refrescar} from '@/componentes/refrescar.tsx';
import {empresaActual, requerir} from '@/lib/auth/cookies.ts';
import {cuantoDe} from '@/lib/cotizar.ts';
import {fechaLarga, horaLocal, horario, variosDias} from '@/lib/fechas.ts';
import {cuantosSon, numeroDe, textoDeOrden} from '@/lib/orden.ts';
import {quienHaceQue} from '@/nucleo/agenda.ts';
import {ErrorNucleo} from '@/nucleo/ctx.ts';
import {ordenDe} from '@/nucleo/orden.ts';
import {cotizaDe} from '@/rubros/index.ts';
import {Barra} from './barra.tsx';
import {QuienHaceQue} from './quien.tsx';

export const metadata: Metadata = {title: 'Orden de pedido'};
export const viewport: Viewport = {themeColor: '#ffffff'};

const Fila = ({nombre, children}: {nombre: string; children: React.ReactNode}) => <div className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-3 py-2"><dt className="text-tinta-2">{nombre}</dt><dd className="font-semibold break-words">{children}</dd></div>;
const Parte = ({titulo, children}: {titulo: string; children: React.ReactNode}) => <section className="border-t border-tinta pt-3 pb-4"><h2 className="text-lg font-semibold">{titulo}</h2>{children}</section>;

/** La hoja que se pega en la cocina: letra grande, el orden de siempre y ni un precio. */
export default async function Orden({params, searchParams}: {params: Promise<{id: string}>; searchParams: Promise<{de?: string}>}) {
  const [{id}, {de}] = await Promise.all([params, searchParams]);
  const ctx = await requerir('gerencia', 'dueno', 'empleado');
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [e, o] = await Promise.all([empresaActual(), ordenDe(ctx, id).catch((err) => { if (err instanceof ErrorNucleo) return null; throw err; })]);
  if (!o) notFound();
  const zona = e.zonaHoraria;
  const menu = cotizaDe(e.rubro).menu.categoria;
  const [comida, otros] = [o.items.filter((i) => i.categoria === menu), o.items.filter((i) => i.categoria !== menu)];
  const empleado = ctx.actor.perfil === 'empleado';
  // Quien coordina ya lo ve en el expediente.
  const hacen = empleado ? await quienHaceQue(ctx, id) : [];
  return (
    <main className="mx-auto max-w-2xl px-4 pt-3 pb-10 sm:pt-6">
      <Refrescar segundos={30} />
      <Barra volver={!empleado ? `/panel/eventos/${id}` : de === 'eventos' ? '/turno/eventos' : '/turno'} texto={textoDeOrden(o, {zona, menu})} />
      <article className="hoja papel px-5 text-[1.0625rem] sm:px-8">
        <header className="py-5">
          <p className="text-tinta-2">Orden de pedido {numeroDe(o.numero)}{o.version > 1 && `, versión ${o.version}`}</p>
          <h1 className="mt-1 break-words">{o.titulo}</h1>
          {(o.cancelada || !o.confirmada) && <p className="mt-2 inline-block rounded-md border border-tinta px-2.5 py-1 font-semibold">{o.cancelada ? 'CANCELADO. No preparar.' : 'Todavía sin confirmar'}</p>}
        </header>
        <dl className="divide-y divide-linea border-t border-tinta pt-1 pb-2">
          {variosDias(o.inicio, o.fin) ? <><Fila nombre="Llegan"><span className="inline-block first-letter:uppercase">{fechaLarga(o.inicio, zona)}, {horaLocal(o.inicio, zona)}</span></Fila><Fila nombre="Se van"><span className="inline-block first-letter:uppercase">{fechaLarga(o.fin, zona)}, {horaLocal(o.fin, zona)}</span></Fila></>
            : <><Fila nombre="Fecha"><span className="inline-block first-letter:uppercase">{fechaLarga(o.inicio, zona)}</span></Fila><Fila nombre="Hora">{horario(o.inicio, o.fin, zona)}</Fila></>}
          {o.recursos.length > 0 && <Fila nombre="Lugar">{o.recursos.join(' y ')}</Fila>}
          <Fila nombre="Personas">{cuantosSon(o.cantidad, o.ninos)}</Fila>
          <Fila nombre="Cliente">{o.cliente}</Fila>
        </dl>
        {comida.length > 0 && <Parte titulo="Menú">{comida.map((i, n) => (
          <div key={n} className="mt-2"><p className="font-semibold">{cuantoDe(i)}</p>{i.hora && <p>Se sirve a las <b>{i.hora}</b></p>}{i.incluye.length > 0 && <ul className="mt-1 list-disc pl-5">{i.incluye.map((x, m) => <li key={m}>{x}</li>)}</ul>}</div>
        ))}</Parte>}
        {(o.montaje || o.detalles.length > 0) && <Parte titulo={e.vocabulario.recurso}><dl className="mt-1 divide-y divide-linea">{o.montaje && <Fila nombre={e.vocabulario.montaje}>{o.montaje}</Fila>}{o.detalles.map((d) => <Fila key={d.nombre} nombre={d.nombre}><span className="uppercase">{d.valor}</span></Fila>)}</dl></Parte>}
        {otros.length > 0 && <Parte titulo="Además"><ul className="mt-1 list-disc pl-5">{otros.map((i, n) => <li key={n}>{cuantoDe(i)}{i.hora && `, a las ${i.hora}`}</li>)}</ul></Parte>}
        {o.notas && <Parte titulo="No olvidar"><p className="mt-1 whitespace-pre-line">{o.notas}</p></Parte>}
        <footer className="border-t border-tinta py-4 text-tinta-2">Responde <span className="font-semibold text-tinta">{o.responde ?? 'Gerencia'}</span></footer>
      </article>
      <QuienHaceQue areas={hacen} ahora={ctx.ahora} zona={zona} />
    </main>
  );
}
