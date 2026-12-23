'use client';

import Link from 'next/link';
import {usePathname} from 'next/navigation';
import {BroadcastIcon, CalendarBlankIcon, SquaresFourIcon, PlusIcon, UsersThreeIcon} from './iconos.ts';

/** En computadora va junto al nombre; en el teléfono, fijo abajo. */
export function Menu({dueno, abajo = false}: {dueno: boolean; abajo?: boolean}) {
  const ruta = usePathname();
  const paginas = [
    ...(dueno ? [{href: '/torre', texto: 'Torre', Icono: BroadcastIcon}] : []),
    {href: '/panel', texto: 'Mando', Icono: SquaresFourIcon},
    {href: '/panel/calendario', texto: 'Calendario', Icono: CalendarBlankIcon},
    {href: '/panel/equipo', texto: 'Equipo', Icono: UsersThreeIcon},
  ];
  if (abajo) {
    return (
      <nav aria-label="Principal" className="fixed inset-x-0 bottom-0 z-20 flex border-t border-linea bg-papel pb-[env(safe-area-inset-bottom)] lg:hidden">
        {[...paginas, {href: '/panel/nuevo', texto: 'Crear', Icono: PlusIcon}].map(({href, texto, Icono}) => (
          <Link key={href} href={href} aria-current={ruta === href ? 'page' : undefined} className="flex h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 text-xs text-tinta-2 aria-[current]:font-medium aria-[current]:text-marca-2">
            <Icono size={20} aria-hidden />{texto}
          </Link>
        ))}
      </nav>
    );
  }
  return (
    <>
      <nav aria-label="Principal" className="absolute left-1/2 hidden -translate-x-1/2 items-center gap-1 rounded-full bg-papel p-1 shadow-hoja lg:flex">
        {paginas.map(({href, texto}) => (
          <Link key={href} href={href} aria-current={ruta === href ? 'page' : undefined}
            className="flex h-9 items-center rounded-full px-4 font-medium text-tinta-2 transition-colors duration-150 hover:text-tinta aria-[current]:bg-bosque aria-[current]:text-white">{texto}</Link>
        ))}
      </nav>
      <Link href="/panel/nuevo" className="boton order-last ml-2 max-lg:hidden"><PlusIcon size={15} weight="bold" aria-hidden /> Crear reserva</Link>
    </>
  );
}
