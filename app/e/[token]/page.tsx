import type {Metadata} from 'next';
import {UsarEnlace} from './usar.tsx';

export const metadata: Metadata = {title: 'Entrar', robots: {index: false}, referrer: 'no-referrer'};

// El enlace se gasta al tocar el botón, no al abrir la página: WhatsApp abre los enlaces para mostrar la vista previa.
export default async function Enlace({params}: {params: Promise<{token: string}>}) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-5 py-10">
      <h1 className="text-2xl">Tu acceso está listo</h1>
      <p className="mt-2 text-tinta-2">Este enlace sirve una sola vez y es solo para ti.</p>
      <UsarEnlace token={(await params).token} />
    </main>
  );
}
