'use client';

import Link from 'next/link';
import {usePathname} from 'next/navigation';
import {BroadcastIcon, CalendarBlankIcon, ListChecksIcon, SquaresFourIcon, PlusIcon, UsersThreeIcon} from './iconos.ts';

/** En computadora va junto al nombre; en el teléfono, fijo abajo. */
export function Menu({abajo = false}: {abajo?: boolean}) {
  const ruta = usePathname();
  const esta = (href: string) => (ruta === href || (href === '/torre' && ruta.startsWith('/torre/')) ? 'page' : undefined);
  const paginas = [
    {href: '/torre', texto: 'Torre', Icono: BroadcastIcon},
    {href: '/panel/ordenes', texto: 'Órdenes', Icono: ListChecksIcon},
    {href: '/panel', texto: 'Eventos', Icono: SquaresFourIcon},
    {href: '/panel/calendario', texto: 'Calendario', Icono: CalendarBlankIcon},
    {href: '/panel/equipo', texto: 'Equipo', Icono: UsersThreeIcon},
  ];
  if (abajo) {
    return (
      <nav aria-label="Principal" className="fixed inset-x-0 bottom-0 z-20 flex border-t border-linea bg-papel pb-[env(safe-area-inset-bottom)] lg:hidden">
        {paginas.map(({href, texto, Icono}) => (
          <Link key={href} href={href} aria-current={esta(href)} className="flex h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 text-xs text-tinta-2 aria-[current]:font-medium aria-[current]:text-marca-2">
            <Icono size={20} aria-hidden />{texto}
          </Link>
        ))}
      </nav>
    );
  }
  return (
    <>
      <nav aria-label="Principal" className="ml-5 hidden h-full gap-6 lg:flex">
        {paginas.map(({href, texto}) => (
          <Link key={href} href={href} aria-current={esta(href)}
            className="flex h-full items-center border-y-2 border-transparent font-medium text-tinta-2 transition-colors duration-150 hover:text-tinta aria-[current]:border-b-marca aria-[current]:text-tinta">{texto}</Link>
        ))}
      </nav>
      <Link href="/panel/nuevo" className="boton order-last ml-2 max-lg:hidden"><PlusIcon size={15} weight="bold" aria-hidden /> Crear reserva</Link>
    </>
  );
}
