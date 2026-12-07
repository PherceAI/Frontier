import type {Metadata} from 'next';
import {redirect} from 'next/navigation';
import {INICIO_DE, usuarioActual} from '@/lib/auth/cookies.ts';
import {Entrada} from './entrada.tsx';

export const metadata: Metadata = {title: 'Entrar'};

export default async function Entrar() {
  const u = await usuarioActual();
  if (u) redirect(INICIO_DE[u.perfil]);
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-5 py-10">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/icono.svg" alt="" width={52} height={52} className="rounded-xl" />
      <h1 className="mt-5 text-2xl">Torre de Control</h1>
      <Entrada />
    </main>
  );
}
