import {empresaActual, requerir} from '@/lib/auth/cookies.ts';
import {Salir} from '@/componentes/salir.tsx';
import {Menu} from './menu.tsx';

export default async function Marco({children}: {children: React.ReactNode}) {
  const ctx = await requerir('gerencia', 'dueno');
  const e = await empresaActual();
  return (
    <>
      <header className="sticky top-0 z-10 border-b border-linea bg-papel">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 px-4 md:flex-nowrap">
          <p className="py-3 font-bold">{e.nombre}</p>
          <Menu dueno={ctx.actor.perfil === 'dueno'} operacion={e.vocabulario.operacion} />
          <div className="ml-auto flex items-center gap-1 text-sm text-tinta-2">
            <span className="hidden lg:inline">{ctx.actor.nombre}</span>
            <Salir />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 pt-6 pb-20">{children}</main>
    </>
  );
}
