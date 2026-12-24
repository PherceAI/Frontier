import type {Metadata} from 'next';
import {redirect} from 'next/navigation';
import {Ser} from '@/componentes/ser.tsx';
import {Logo} from '@/componentes/ui.tsx';
import {INICIO_DE, quienEspera, usuarioActual} from '@/lib/auth/cookies.ts';
import {modoCentral, nombreCentral, urlCentral} from '@/lib/central.ts';
import {getDb} from '@/lib/db/index.ts';
import {deLaPuerta} from '@/nucleo/central.ts';
import {Bienvenida} from './bienvenida.tsx';
import {ClaveCentral, PorCentral} from './central.tsx';
import {Entrada} from './entrada.tsx';

export const metadata: Metadata = {title: 'Entrar'};

export default async function Entrar() {
  const u = await usuarioActual();
  if (u) redirect(INICIO_DE[u.perfil]);
  const espera = urlCentral ? await quienEspera() : null;
  const quien = espera && await deLaPuerta(await getDb(), espera.quien);
  return (
    <main className="grid min-h-dvh lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <Bienvenida />
      <div className="mx-auto flex w-full max-w-[22rem] flex-col justify-center px-4 py-12 lg:px-0">
        <Ser className="size-[4.5rem] lg:hidden" />
        <Logo className="size-10 max-lg:hidden" />
        <h1 className="mt-6">Entra a Torre de Control</h1>
        {quien ? <ClaveCentral nombre={quien.nombre} tiene={Boolean(quien.claveHash)} />
          : urlCentral ? <PorCentral url={urlCentral} nombre={nombreCentral} modo={modoCentral} />
            : <><p className="mt-1 text-tinta-2">Usa los datos que te dio Gerencia.</p><div className="mt-6"><Entrada /></div></>}
      </div>
    </main>
  );
}
