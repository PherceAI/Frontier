import type {Metadata} from 'next';
import {notFound, redirect} from 'next/navigation';
import {Formulario} from '@/app/panel/nuevo/formulario.tsx';
import {Encabezado} from '@/componentes/ui.tsx';
import {empresaActual, requerir} from '@/lib/auth/cookies.ts';
import {fechaLocal, horaLocal} from '@/lib/fechas.ts';
import {catalogo, expediente} from '@/nucleo/consultas.ts';
import {ErrorNucleo} from '@/nucleo/ctx.ts';

export const metadata: Metadata = {title: 'Cambiar'};

export default async function Cambiar({params}: {params: Promise<{id: string}>}) {
  const {id} = await params;
  const ctx = await requerir('gerencia', 'dueno');
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [e, c, x] = await Promise.all([empresaActual(), catalogo(ctx), expediente(ctx, id).catch((err) => { if (err instanceof ErrorNucleo) return null; throw err; })]);
  if (!x) notFound();
  const {op, datos} = x;
  if (op.estado !== 'tentativa' && op.estado !== 'confirmada') redirect(`/panel/eventos/${id}`);
  const zona = e.zonaHoraria;
  const fecha = fechaLocal(op.inicio, zona);
  return (
    <>
      <Encabezado titulo={`Cambiar «${op.titulo}»`} detalle="Torre te muestra a quién afecta antes de avisar." />
      <Formulario
        zona={zona} hoy={fechaLocal(ctx.ahora, zona)} vocabulario={e.vocabulario} politicas={e.politicas} fecha={fecha} recurso={null}
        areas={c.areas.map(({clave, nombre}) => ({clave, nombre}))} recursos={c.recursos.map(({id, nombre, capacidad}) => ({id, nombre, capacidad}))}
        categorias={c.categorias.map(({clave, nombre, sinonimos}) => ({clave, nombre, sinonimos}))} reglas={[]}
        editar={{
          id, confirmada: op.estado === 'confirmada', recursoIds: c.recursos.filter((r) => x.recursos.includes(r.nombre)).map((r) => r.id),
          items: datos.items.map((i) => ({descripcion: i.descripcion, cantidad: String(i.cantidad), categoria: i.categoria ?? ''})),
          campos: {
            clase: op.clase, fechaFin: fechaLocal(op.fin, zona), titulo: op.titulo, cliente: op.cliente, contacto: op.contacto ?? '', fecha, desde: horaLocal(op.inicio, zona), hasta: horaLocal(op.fin, zona), cantidad: String(op.cantidad),
            total: op.totalCentavos ? String(op.totalCentavos / 100).replace('.', ',') : '', montaje: datos.montaje ?? '', notas: datos.notas ?? '',
          },
        }}
      />
    </>
  );
}
