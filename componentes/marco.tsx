import {empresaActual, requerir} from '@/lib/auth/cookies.ts';
import type {Perfil} from '@/lib/db/schema.ts';
import {Menu} from './menu.tsx';
import {Salir} from './salir.tsx';
import {Avatar, Logo} from './ui.tsx';

/** El marco de Gerencia y del Dueño: barra lateral flotante en computadora, pestañas abajo en el teléfono. */
export async function Marco({perfiles, children}: {perfiles: Perfil[]; children: React.ReactNode}) {
  const ctx = await requerir(...perfiles);
  const e = await empresaActual();
  const dueno = ctx.actor.perfil === 'dueno';
  const marca = (
    <div className="flex min-w-0 items-center gap-3">
      <Logo />
      <p className="min-w-0 leading-tight"><span className="block truncate font-semibold tracking-[-0.015em]">{e.nombre}</span><span className="block text-[0.8125rem] text-tinta-2">Torre de Control</span></p>
    </div>
  );
  return (
    <div className="mx-auto max-w-[1440px] lg:grid lg:grid-cols-[15.5rem_minmax(0,1fr)] lg:gap-9 lg:px-5">
      <aside className="hoja sticky top-5 my-5 hidden h-[calc(100dvh-2.5rem)] flex-col p-4 lg:flex">
        <div className="px-1 pt-1 pb-6">{marca}</div>
        <Menu dueno={dueno} operacion={e.vocabulario.operacion} />
        <div className="mt-auto flex items-center gap-3 border-t border-linea pt-4 pl-1">
          <Avatar nombre={ctx.actor.nombre} className="size-9" />
          <p className="min-w-0 flex-1 leading-tight"><span className="block truncate text-sm font-semibold">{ctx.actor.nombre}</span><span className="text-[0.8125rem] text-tinta-2">{dueno ? 'Dirección' : 'Gerencia'}</span></p>
          <Salir />
        </div>
      </aside>
      <header className="flex items-center justify-between gap-4 px-4 pt-4 lg:hidden">{marca}<Salir /></header>
      <main className="min-w-0 px-4 pt-7 pb-28 lg:px-0 lg:pt-10 lg:pr-4 lg:pb-16">{children}</main>
      <Menu abajo dueno={dueno} operacion={e.vocabulario.operacion} />
    </div>
  );
}
