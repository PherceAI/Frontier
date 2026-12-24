import type {Metadata} from 'next';
import {Encabezado} from '@/componentes/ui.tsx';
import {empresaActual, requerir} from '@/lib/auth/cookies.ts';
import {catalogo} from '@/nucleo/consultas.ts';
import {Espacios} from './espacios.tsx';

export const metadata: Metadata = {title: 'Espacios'};

export default async function PaginaEspacios() {
  const ctx = await requerir('gerencia', 'dueno');
  const [e, {recursos}] = await Promise.all([empresaActual(), catalogo(ctx)]);
  const v = e.vocabulario;
  return (
    <>
      <Encabezado titulo={v.recursos} detalle="Lo que se puede reservar. La Torre no deja usar dos veces lo mismo a la misma hora." />
      <Espacios uno={v.recurso} cantidad={v.cantidad} recursos={recursos.map(({id, nombre, capacidad}) => ({id, nombre, capacidad}))} />
    </>
  );
}
