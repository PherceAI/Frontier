import type {Metadata} from 'next';
import {Encabezado} from '@/componentes/ui.tsx';
import {empresaActual, requerir} from '@/lib/auth/cookies.ts';
import {cartaDe} from '@/nucleo/carta.ts';
import {catalogo} from '@/nucleo/consultas.ts';
import {cotizaDe} from '@/rubros/index.ts';
import {Precios} from './precios.tsx';

export const metadata: Metadata = {title: 'Menús y precios'};

export default async function PaginaPrecios() {
  const ctx = await requerir('gerencia', 'dueno');
  const [e, carta, {categorias}] = await Promise.all([empresaActual(), cartaDe(ctx), catalogo(ctx)]);
  return (
    <div className="mx-auto max-w-2xl">
      <Encabezado titulo="Menús y precios" detalle="Al cotizar solo se toca y el precio ya está. Cambiarlo aquí no cambia lo que ya cotizaste." />
      <Precios carta={carta} menu={cotizaDe(e.rubro).menu.categoria} tipos={categorias.map(({clave, nombre, sinonimos}) => ({clave, nombre, sinonimos}))} />
    </div>
  );
}
