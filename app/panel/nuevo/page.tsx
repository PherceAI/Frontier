import type {Metadata} from 'next';
import {Encabezado} from '@/componentes/ui.tsx';
import {empresaActual, requerir} from '@/lib/auth/cookies.ts';
import {aUtc, fechaLocal, sumarDias} from '@/lib/fechas.ts';
import {catalogo} from '@/nucleo/consultas.ts';
import {Formulario} from './formulario.tsx';

export const metadata: Metadata = {title: 'Nueva reserva'};

export default async function Nuevo({searchParams}: {searchParams: Promise<{fecha?: string; recurso?: string; clase?: string}>}) {
  const ctx = await requerir('gerencia', 'dueno');
  const [e, c, q] = await Promise.all([empresaActual(), catalogo(ctx), searchParams]);
  const hoy = fechaLocal(ctx.ahora, e.zonaHoraria);
  return (
    <>
      <Encabezado titulo="Nueva reserva" detalle="Al confirmarla, cada área recibe sus tareas sola." />
      <Formulario
        zona={e.zonaHoraria} hoy={hoy} vocabulario={e.vocabulario} politicas={e.politicas}
        fecha={q.fecha && aUtc(q.fecha, '00:00', e.zonaHoraria) ? q.fecha : sumarDias(hoy, 7)}
        recurso={c.recursos.find((r) => r.id === q.recurso)?.id ?? null} clase={q.clase}
        areas={c.areas.map(({clave, nombre}) => ({clave, nombre}))}
        recursos={c.recursos.map(({id, nombre, capacidad}) => ({id, nombre, capacidad}))}
        categorias={c.categorias.map(({clave, nombre, sinonimos}) => ({clave, nombre, sinonimos}))}
        reglas={c.reglas.map(({clave, nombre, condicion, tareas}) => ({clave, nombre, condicion, tareas}))}
      />
    </>
  );
}
