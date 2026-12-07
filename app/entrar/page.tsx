import type {Metadata, Viewport} from 'next';
import {redirect} from 'next/navigation';
import {Check, ClipboardList, TriangleAlert} from 'lucide-react';
import {Radar} from '@/componentes/heroe.tsx';
import {Logo} from '@/componentes/ui.tsx';
import {INICIO_DE, usuarioActual} from '@/lib/auth/cookies.ts';
import {Entrada} from './entrada.tsx';

export const metadata: Metadata = {title: 'Entrar'};
export const viewport: Viewport = {themeColor: '#1a4ae0'};

// Lo que hace el sistema, contado con un caso que le pasa a cualquier negocio.
const HISTORIA = [
  {Icono: ClipboardList, color: 'text-azul', titulo: 'Torre pide contar el material.', hora: 'Tres días antes'},
  {Icono: TriangleAlert, color: 'text-[#e05a12]', titulo: 'Bodega cuenta 120. Torre avisa que faltan 30.', hora: 'En ese momento'},
  {Icono: Check, color: 'text-verde', titulo: 'Gerencia lo resuelve y todo llega completo.', hora: 'Con dos días de margen'},
];

export default async function Entrar() {
  const u = await usuarioActual();
  if (u) redirect(INICIO_DE[u.perfil]);
  return (
    <main className="grid min-h-dvh lg:grid-cols-2 lg:p-4">
      <section className="flex flex-col lg:justify-center lg:px-6 lg:py-12">
        <div className="relative overflow-hidden px-6 pt-[max(3.5rem,env(safe-area-inset-top))] pb-16 max-lg:panel-azul lg:mx-auto lg:w-full lg:max-w-[22.5rem] lg:p-0">
          <Radar vivo className="-top-56 -right-56 w-[560px] lg:hidden" />
          <div className="relative mx-auto max-w-[22.5rem]">
            <Logo claro className="size-12 lg:hidden" />
            <Logo className="size-12 max-lg:hidden" />
            <h1 className="mt-6 text-[2rem] tracking-[-0.035em]">Entra a tu torre</h1>
            <p className="mt-1 text-white/85 lg:text-tinta-2">Lo que te toca hoy, en un solo lugar.</p>
          </div>
        </div>
        <div className="relative -mt-8 flex-1 rounded-t-[28px] bg-pista px-6 pt-7 pb-12 lg:mx-auto lg:mt-8 lg:w-full lg:max-w-[22.5rem] lg:flex-none lg:p-0">
          <div className="mx-auto max-w-[22.5rem]"><Entrada /></div>
        </div>
      </section>
      <section className="relative hidden flex-col justify-between overflow-hidden panel-azul rounded-[28px] p-12 lg:flex xl:p-16">
        <Radar vivo className="-right-72 -bottom-80 w-[1000px]" />
        <p className="relative flex items-center gap-3 font-medium"><span className="luz relative size-2 rounded-full bg-[#6ff0b0]" aria-hidden /> Torre de Control</p>
        <div className="relative">
          <p className="max-w-[12ch] text-[3.25rem] leading-[1.04] font-medium tracking-[-0.04em] xl:text-[4rem]">Siempre hay alguien pendiente</p>
          <p className="mt-5 max-w-[42ch] text-lg leading-relaxed text-white/90">Torre coordina, revisa y avisa a tiempo. El dueño sabe cómo va todo y el equipo no carga solo con los problemas.</p>
          <ol className="mt-10 max-w-md">
            {HISTORIA.map((h, i) => (
              <li key={h.hora} className="entra relative flex gap-4 pb-7 last:pb-0" style={{animationDelay: `${200 + i * 180}ms`}}>
                {i < 2 && <span className="absolute top-10 bottom-0 left-5 w-px bg-white/30" aria-hidden />}
                <span className={`flex size-10 shrink-0 items-center justify-center rounded-full bg-white ${h.color}`}><h.Icono size={18} strokeWidth={2} aria-hidden /></span>
                <span><span className="block font-medium">{h.titulo}</span><span className="text-sm text-white/85">{h.hora}</span></span>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </main>
  );
}
