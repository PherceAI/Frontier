'use client';

import Link from 'next/link';
import {usePathname} from 'next/navigation';
import {Plus} from 'lucide-react';

export function Menu({dueno, operacion}: {dueno: boolean; operacion: string}) {
  const ruta = usePathname();
  const paginas = [...(dueno ? [['/torre', 'Torre']] : []), ['/panel', 'Hoy'], ['/panel/calendario', 'Calendario'], ['/panel/equipo', 'Equipo']];
  return (
    <nav className="order-last -mx-4 flex w-screen items-center gap-1 overflow-x-auto px-3 pb-2 md:order-none md:mx-0 md:w-auto md:p-0">
      {paginas.map(([href, texto]) => (
        <Link key={href} href={href} aria-current={ruta === href ? 'page' : undefined}
          className="flex min-h-11 items-center rounded-md px-3 text-tinta-2 hover:bg-[#eef2f6] aria-[current]:bg-[#e4ebf3] aria-[current]:font-bold aria-[current]:text-tinta">
          {texto}
        </Link>
      ))}
      <Link href="/panel/nuevo" className="boton ml-1 px-3"><Plus size={18} aria-hidden /> {operacion}</Link>
    </nav>
  );
}
