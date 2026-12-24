import type {Metadata} from 'next';
import {redirect} from 'next/navigation';
import {IconoArea} from '@/componentes/area.tsx';
import {Logo} from '@/componentes/ui.tsx';
import {INICIO_DE, quienEspera, usuarioActual} from '@/lib/auth/cookies.ts';
import {modoCentral, nombreCentral, urlCentral} from '@/lib/central.ts';
import {getDb} from '@/lib/db/index.ts';
import {deLaPuerta} from '@/nucleo/central.ts';
import {ClaveCentral, PorCentral} from './central.tsx';
import {Entrada} from './entrada.tsx';

export const metadata: Metadata = {title: 'Entrar'};

/** Las áreas alrededor de la torre: [área, distancia al centro en %, ángulo]. */
const ORBITA: [string, number, number][] = [
  ['recepcion', 23, -70], ['cocina', 23, 45], ['limpieza', 23, 170],
  ['habitaciones', 36, -20], ['restaurante', 36, 75], ['lavanderia', 36, 135], ['montaje', 36, -140],
  ['bodega', 48, 20], ['audio', 48, -100], ['mantenimiento', 48, -45], ['cobranza', 48, 105],
];

export default async function Entrar() {
  const u = await usuarioActual();
  if (u) redirect(INICIO_DE[u.perfil]);
  const espera = urlCentral ? await quienEspera() : null;
  const quien = espera && await deLaPuerta(await getDb(), espera.quien);
  return (
    <main className="grid min-h-dvh lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:p-3">
      <div className="hondo hidden rounded-3xl lg:flex lg:flex-col lg:justify-between lg:p-10">
        <p className="text-[2.5rem] leading-[1.1] font-medium tracking-[-0.035em] text-balance">Todas las áreas.<br />Un solo lugar.</p>
        <div className="relative mx-auto aspect-square w-full max-w-[34rem]" aria-hidden>
          <svg viewBox="0 0 100 100" className="absolute inset-0 size-full" fill="none" stroke="white">{[11, 23, 36, 48].map((r) => <circle key={r} cx="50" cy="50" r={r} strokeWidth="0.2" opacity="0.28" />)}</svg>
          <span className="absolute top-1/2 left-1/2 flex size-20 -translate-1/2 items-center justify-center rounded-full bg-white/12"><Logo className="size-11 !bg-transparent" /></span>
          {ORBITA.map(([area, r, g]) => (
            <span key={area} className="absolute -translate-1/2" style={{left: `${50 + r * Math.cos((g * Math.PI) / 180)}%`, top: `${50 + r * Math.sin((g * Math.PI) / 180)}%`}}><IconoArea clave={area} className="size-12 !rounded-2xl" tamano={24} /></span>
          ))}
        </div>
      </div>
      <div className="mx-auto flex w-full max-w-[22rem] flex-col justify-center px-4 py-12 lg:px-0">
        <Logo className="size-10" />
        <h1 className="mt-6 text-[1.75rem] font-medium tracking-[-0.03em]">Entra a Torre de Control</h1>
        {quien ? <ClaveCentral nombre={quien.nombre} tiene={Boolean(quien.claveHash)} />
          : urlCentral ? <PorCentral url={urlCentral} nombre={nombreCentral} modo={modoCentral} />
            : <><p className="mt-1 text-tinta-2">Usa los datos que te dio Gerencia.</p><div className="mt-6"><Entrada /></div></>}
      </div>
    </main>
  );
}
