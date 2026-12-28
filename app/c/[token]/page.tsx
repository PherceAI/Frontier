import type {Metadata} from 'next';
import {CheckCircleIcon} from '@/componentes/iconos.ts';
import {ctxDeCliente} from '@/lib/auth/enlace-cliente.ts';
import {valorDe, vecesDe} from '@/lib/cotizar.ts';
import {dinero} from '@/lib/dinero.ts';
import {fechaLarga, horaLocal, horario, variosDias} from '@/lib/fechas.ts';
import {cuantosSon, numeroDe} from '@/lib/orden.ts';
import {vistaCliente} from '@/nucleo/cotizacion.ts';
import {ErrorNucleo} from '@/nucleo/ctx.ts';
import {Aceptar} from './aceptar.tsx';

export const metadata: Metadata = {title: {absolute: 'Tu cotización'}, robots: {index: false, follow: false}, referrer: 'no-referrer', openGraph: {title: 'Tu cotización', description: 'Revísala y acéptala aquí.'}};
export const dynamic = 'force-dynamic';

const Dato = ({nombre, children}: {nombre: string; children: React.ReactNode}) => <div className="grid gap-0.5 py-3 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-4"><dt className="text-tinta-2">{nombre}</dt><dd className="font-medium break-words">{children}</dd></div>;

/** Lo que abre el cliente. Se acepta al tocar el botón, nunca al abrir: WhatsApp visita los enlaces para mostrar la vista previa. */
export default async function Cotizacion({params}: {params: Promise<{token: string}>}) {
  const {token} = await params;
  const c = await ctxDeCliente(token);
  const v = c && await vistaCliente(c.ctx, c.id).catch((e) => { if (e instanceof ErrorNucleo) return null; throw e; });
  if (!v) return <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6 py-10"><h1>Este enlace no funciona</h1><p className="mt-2 text-tinta-2">Puede que esté incompleto. Pide que te lo envíen otra vez.</p></main>;
  const debe = v.totalCentavos - v.pagadoCentavos;
  const anticipo = v.anticipoCentavos - v.pagadoCentavos;
  const dia = (d: Date) => fechaLarga(d, v.zona);
  return (
    <main className="mx-auto max-w-xl px-4 pt-6 pb-10 sm:pt-10">
      <p className="font-semibold">{v.empresa}</p>
      <h1 className="mt-4 text-balance">{v.titulo}</h1>
      <p className="mt-1 text-tinta-2">Cotización {numeroDe(v.numero)} para {v.cliente}</p>

      {v.cancelada ? <p className="hoja mt-5 p-4">Esta cotización se canceló. Si es un error, escríbenos.</p>
        : v.vencida ? <p className="hoja mt-5 p-4">Esta cotización venció y el lugar ya no está apartado. Escríbenos y la revisamos.</p>
        : v.aceptadaEn ? (
          <div className="hoja mt-5 flex gap-3 p-4"><CheckCircleIcon size={26} weight="fill" className="shrink-0 text-verde" aria-hidden />
            <div><p className="text-lg font-medium">Ya la aceptaste</p><p className="text-tinta-2">{v.confirmada ? (debe > 0 ? `Está confirmada. Quedan por pagar ${dinero(debe)}.` : 'Está confirmada y pagada. Te esperamos.') : anticipo > 0 ? `Para confirmarla falta el anticipo de ${dinero(anticipo)}.` : 'Pronto te confirmamos.'}</p></div></div>
        ) : v.cambio ? <p className="hoja mt-5 p-4"><b>Cambió desde que la aceptaste.</b> Revísala y acéptala otra vez.</p> : null}

      <dl className="hoja mt-5 divide-y divide-linea px-4">
        {variosDias(v.inicio, v.fin) ? <><Dato nombre="Llegan"><span className="inline-block first-letter:uppercase">{dia(v.inicio)}, {horaLocal(v.inicio, v.zona)}</span></Dato><Dato nombre="Se van"><span className="inline-block first-letter:uppercase">{dia(v.fin)}, {horaLocal(v.fin, v.zona)}</span></Dato></>
          : <Dato nombre="Cuándo"><span className="inline-block first-letter:uppercase">{dia(v.inicio)}</span><br />{horario(v.inicio, v.fin, v.zona)}</Dato>}
        {v.recursos.length > 0 && <Dato nombre="Dónde">{v.recursos.join(' y ')}</Dato>}
        <Dato nombre="Personas">{cuantosSon(v.cantidad, v.ninos)}</Dato>
        {v.montaje && <Dato nombre={v.vocabulario.montaje}>{v.montaje}</Dato>}
        {v.detalles.map((d) => <Dato key={d.nombre} nombre={d.nombre}>{d.valor}</Dato>)}
        {v.notas && <Dato nombre="Además"><span className="whitespace-pre-line">{v.notas}</span></Dato>}
      </dl>

      <section className="hoja mt-4 px-4 pb-4" aria-label="Lo que incluye">
        <ul className="divide-y divide-linea">
          {v.items.map((i, n) => (
            <li key={n} className="flex justify-between gap-4 py-3">
              <div className="min-w-0"><p className="font-medium break-words">{i.descripcion}{i.hora && `, ${i.hora}`}</p>
                {(i.cantidad > 1 || i.veces) && <p className="text-[0.9375rem] text-tinta-2">{[i.cantidad, i.precioCentavos !== undefined && dinero(i.precioCentavos), vecesDe(i)].filter(Boolean).join(' × ')}</p>}
                {i.incluye && <ul className="mt-1 text-[0.9375rem] text-tinta-2">{i.incluye.map((x, m) => <li key={m}>{x}</li>)}</ul>}</div>
              {i.precioCentavos !== undefined && <p className="shrink-0">{dinero(valorDe(i))}</p>}
            </li>
          ))}
          {v.ajusteCentavos < 0 && <li className="flex justify-between gap-4 py-3"><span>Descuento</span><span>−{dinero(-v.ajusteCentavos)}</span></li>}
        </ul>
        <p className="flex items-baseline justify-between gap-4 border-t border-linea-2 pt-4"><span className="text-lg">Total</span><span className="text-[1.75rem] leading-none font-medium tracking-[-0.03em]">{dinero(v.totalCentavos)}</span></p>
        {v.pagadoCentavos > 0 && <p className="mt-2 flex justify-between gap-4 text-tinta-2"><span>Ya pagaste</span><span>{dinero(v.pagadoCentavos)}</span></p>}
      </section>

      {v.puedeAceptar && !v.aceptadaEn && (
        <div className="mt-5">
          <Aceptar token={token} version={v.version} />
          <p className="mt-2.5 text-center text-tinta-2">{v.confirmada ? 'Así confirmas los cambios.' : `Se confirma con ${dinero(anticipo > 0 ? anticipo : v.anticipoCentavos)} de anticipo.${v.expiraEn ? ` El lugar está apartado hasta el ${dia(v.expiraEn)}, ${horaLocal(v.expiraEn, v.zona)}.` : ''}`}</p>
        </div>
      )}
    </main>
  );
}
