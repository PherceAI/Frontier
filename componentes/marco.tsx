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

/** Arriba, una barra ligera que no le quita ancho a la pantalla. En el teléfono, un muelle al alcance del pulgar. */
export async function Marco({perfiles, children}: {perfiles: Perfil[]; children: React.ReactNode}) {
  const ctx = await requerir(...perfiles);
  const [e, avisos] = await Promise.all([empresaActual(), avisosDe(ctx)]);
  const dueno = ctx.actor.perfil === 'dueno';
  return (
    <div className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8">
      <header className="flex items-center justify-between gap-4 pt-4 lg:grid lg:grid-cols-[1fr_auto_1fr] lg:pt-6">
        <div className="flex min-w-0 items-center gap-3">
          <Logo className="size-10" />
          <p className="min-w-0 truncate text-lg font-semibold tracking-[-0.025em]">{e.nombre}</p>
        </div>
        <Menu dueno={dueno} operacion={e.vocabulario.operacion} />
        <div className="flex items-center justify-end gap-2">
          <Campana avisos={avisos} />
          <span className="ml-1 hidden items-center gap-2.5 lg:flex"><Avatar nombre={ctx.actor.nombre} className="size-11 text-sm" /><span className="hidden text-sm leading-tight font-semibold xl:block">{ctx.actor.nombre}<span className="block font-normal text-tinta-2">{dueno ? 'Dirección' : 'Gerencia'}</span></span></span>
          <Salir />
        </div>
      </header>
      <main className="min-w-0 pt-6 pb-36 lg:pt-8 lg:pb-20">{children}</main>
      <Menu abajo dueno={dueno} operacion={e.vocabulario.operacion} />
    </div>
  );
}
