import {empresaActual, requerir} from '@/lib/auth/cookies.ts';
import type {Perfil} from '@/lib/db/schema.ts';
import {faltan} from '@/lib/fechas.ts';
import {misAvisos} from '@/nucleo/avisos.ts';
import type {Ctx} from '@/nucleo/ctx.ts';
import {Campana} from './campana.tsx';
import {Menu} from './menu.tsx';
import {Salir} from './salir.tsx';
import {Avatar, Logo} from './ui.tsx';

export const avisosDe = async (ctx: Ctx) => (await misAvisos(ctx)).map((a) => ({
  id: a.id, nivel: a.nivel, titulo: a.titulo, texto: a.texto, operacionId: a.operacionId, nuevo: !a.leidoEn, hace: ctx.ahora.getTime() - a.en.getTime() < 60_000 ? 'Ahora mismo' : faltan(a.en, ctx.ahora).replace('hace', 'Hace'),
}));

/** Arriba, una barra delgada. En el teléfono, las secciones quedan abajo, al alcance del pulgar. */
export async function Marco({perfiles, children}: {perfiles: Perfil[]; children: React.ReactNode}) {
  const ctx = await requerir(...perfiles);
  const [e, avisos] = await Promise.all([empresaActual(), avisosDe(ctx)]);
  const dueno = ctx.actor.perfil === 'dueno';
  return (
    <>
      <header className="sticky top-0 z-20 bg-pista/90 backdrop-blur-md">
        <div className="relative mx-auto flex h-[4.25rem] max-w-[1560px] items-center gap-4 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-2.5">
          <Logo className="size-8" />
          <p className="min-w-0 truncate font-semibold">{e.nombre}</p>
        </div>
        <Menu dueno={dueno} />
        <div className="ml-auto flex items-center justify-end gap-1">
          <Campana avisos={avisos} />
          <span className="mx-2 hidden items-center gap-2 lg:flex"><Avatar nombre={ctx.actor.nombre} className="size-8 text-xs" /><span className="hidden text-[0.8125rem] xl:block">{ctx.actor.nombre}<span className="text-tinta-2">, {dueno ? 'Dirección' : 'Gerencia'}</span></span></span>
          <Salir />
        </div>
        </div>
      </header>
      <main className="mx-auto min-w-0 max-w-[1200px] px-4 pt-3 pb-24 has-data-ancho:max-w-[1560px] sm:px-6 lg:pb-12">{children}</main>
      <Menu abajo dueno={dueno} />
    </>
  );
}
