'use client';

import Link from 'next/link';
import {usePathname} from 'next/navigation';
import {BroadcastIcon, CalendarBlankIcon, LightningIcon, PlusIcon, UsersThreeIcon} from './iconos.ts';

/** En computadora va arriba, al centro; en el teléfono flota abajo. */
export function Menu({dueno, operacion, abajo = false}: {dueno: boolean; operacion: string; abajo?: boolean}) {
  const ruta = usePathname();
  const paginas = [
    ...(dueno ? [{href: '/torre', texto: 'Torre', Icono: BroadcastIcon}] : []),
    {href: '/panel', texto: 'Hoy', Icono: LightningIcon},
    {href: '/panel/calendario', texto: 'Calendario', Icono: CalendarBlankIcon},
    {href: '/panel/equipo', texto: 'Equipo', Icono: UsersThreeIcon},
  ];
  if (abajo) {
    return (
      <nav aria-label="Principal" className="pointer-events-none fixed inset-x-0 bottom-0 z-20 px-4 pb-[max(0.875rem,env(safe-area-inset-bottom))] lg:hidden">
        <div className="pointer-events-auto mx-auto flex h-[4.25rem] max-w-md items-center gap-1 rounded-full bg-noche p-1.5 text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.2),0_22px_40px_-14px_rgb(7_15_44/0.75)]">
          {paginas.map(({href, texto, Icono}) => (
            <Link key={href} href={href} aria-current={ruta === href ? 'page' : undefined}
              className="flex h-full min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-full text-[0.75rem] font-medium text-white/75 transition-colors duration-300 aria-[current]:bg-white/14 aria-[current]:text-white">
              <Icono size={22} weight={ruta === href ? 'fill' : 'regular'} aria-hidden />{texto}
            </Link>
          ))}
          <Link href="/panel/nuevo" aria-label={`Crear ${operacion.toLowerCase()}`} className="boton ml-0.5 size-14 shrink-0 px-0"><PlusIcon size={24} weight="bold" aria-hidden /></Link>
        </div>
      </nav>
    );
  }
  return (
    <nav aria-label="Principal" className="hidden items-center gap-1 rounded-full bg-papel p-1.5 shadow-hoja lg:flex">
      {paginas.map(({href, texto, Icono}) => (
        <Link key={href} href={href} aria-current={ruta === href ? 'page' : undefined}
          className="flex h-10 items-center gap-2 rounded-full px-4 font-medium text-tinta-2 transition-colors duration-300 hover:text-tinta aria-[current]:bg-azul-suave aria-[current]:font-semibold aria-[current]:text-azul-2">
          <Icono size={18} weight="fill" className={ruta === href ? '' : 'opacity-60'} aria-hidden /> {texto}
        </Link>
      ))}
      <Link href="/panel/nuevo" className="boton ml-2 min-h-10 px-4 text-[0.9375rem]"><PlusIcon size={17} weight="bold" aria-hidden /> Crear {operacion.toLowerCase()}</Link>
    </nav>
  );
}
