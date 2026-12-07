'use client';

import Link from 'next/link';
import {usePathname} from 'next/navigation';
import {CalendarDays, LayoutList, Plus, TowerControl, UsersRound} from 'lucide-react';

/** En computadora va en la barra lateral; en el teléfono, abajo y al alcance del pulgar. */
export function Menu({dueno, operacion, abajo = false}: {dueno: boolean; operacion: string; abajo?: boolean}) {
  const ruta = usePathname();
  const paginas = [
    ...(dueno ? [{href: '/torre', texto: 'Torre', Icono: TowerControl}] : []),
    {href: '/panel', texto: 'Hoy', Icono: LayoutList},
    {href: '/panel/calendario', texto: 'Calendario', Icono: CalendarDays},
    {href: '/panel/equipo', texto: 'Equipo', Icono: UsersRound},
  ];
  if (abajo) {
    return (
      <nav aria-label="Principal" className="fixed inset-x-0 bottom-0 z-20 border-t border-linea bg-papel/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg lg:hidden">
        <div className="mx-auto flex h-16 max-w-lg items-stretch px-2">
          {[...paginas, {href: '/panel/nuevo', texto: operacion, Icono: Plus}].map(({href, texto, Icono}) => (
            <Link key={href} href={href} aria-current={ruta === href ? 'page' : undefined}
              className="flex min-w-0 flex-1 flex-col items-center justify-center gap-1 text-xs text-tinta-2 aria-[current]:font-semibold aria-[current]:text-azul">
              <span className={href === '/panel/nuevo' ? 'flex h-6 w-9 items-center justify-center rounded-full bg-azul text-white' : 'flex h-6 items-center'}><Icono size={href === '/panel/nuevo' ? 17 : 21} strokeWidth={ruta === href ? 2.1 : 1.7} aria-hidden /></span>
              {texto}
            </Link>
          ))}
        </div>
      </nav>
    );
  }
  return (
    <nav aria-label="Principal" className="space-y-1">
      <Link href="/panel/nuevo" className="boton mb-5 w-full"><Plus size={18} aria-hidden /> Crear {operacion.toLowerCase()}</Link>
      {paginas.map(({href, texto, Icono}) => (
        <Link key={href} href={href} aria-current={ruta === href ? 'page' : undefined}
          className="flex h-11 items-center gap-3 rounded-xl px-3 text-tinta-2 transition-colors hover:bg-suave hover:text-tinta aria-[current]:bg-azul-suave aria-[current]:font-semibold aria-[current]:text-azul">
          <Icono size={19} strokeWidth={ruta === href ? 2 : 1.7} aria-hidden /> {texto}
        </Link>
      ))}
    </nav>
  );
}
