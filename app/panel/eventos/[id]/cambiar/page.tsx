import type {Metadata} from 'next';
import {notFound, redirect} from 'next/navigation';
import {Cotizar} from '@/app/panel/cotizar/cotizar.tsx';
import {datosParaCotizar} from '@/app/panel/cotizar/datos.ts';
import {empresaActual, requerir} from '@/lib/auth/cookies.ts';
import {conPrecios} from '@/lib/cotizar.ts';
import {fechaLocal, horaLocal} from '@/lib/fechas.ts';
import {expediente} from '@/nucleo/consultas.ts';
import {ErrorNucleo} from '@/nucleo/ctx.ts';

export const metadata: Metadata = {title: 'Cambiar'};

export default async function Cambiar({params}: {params: Promise<{id: string}>}) {
  const {id} = await params;
  const ctx = await requerir('gerencia', 'dueno');
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [e, datos, x] = await Promise.all([empresaActual(), datosParaCotizar(ctx), expediente(ctx, id).catch((err) => { if (err instanceof ErrorNucleo) return null; throw err; })]);
  if (!x) notFound();
  const {op, datos: d} = x;
  if (op.estado !== 'tentativa' && op.estado !== 'confirmada') redirect(`/panel/eventos/${id}`);
  const zona = e.zonaHoraria;
  return (
    <Cotizar {...datos} editar={{id, confirmada: op.estado === 'confirmada', borrador: {
      clase: op.clase, titulo: op.titulo, cliente: op.cliente, contacto: op.contacto ?? '', fecha: fechaLocal(op.inicio, zona), fechaFin: fechaLocal(op.fin, zona), desde: horaLocal(op.inicio, zona), hasta: horaLocal(op.fin, zona),
      adultos: op.cantidad - (d.ninos ?? 0), ninos: d.ninos ?? 0, recursoIds: datos.recursos.filter((r) => x.recursos.includes(r.nombre)).map((r) => r.id),
      montaje: d.montaje ?? '', detalles: Object.fromEntries((d.detalles ?? []).map((y) => [y.nombre, y.valor])), notas: d.notas ?? '', items: d.items,
      // Lo que se anotó antes solo trae el total: ese es el precio acordado.
      ajusteCentavos: d.ajusteCentavos ?? (conPrecios(d) || !op.totalCentavos ? null : op.totalCentavos),
    }}} />
  );
}
