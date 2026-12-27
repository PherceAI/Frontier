'use client';

import {useEffect, useState} from 'react';
import {estaDentro} from '@/componentes/dentro.tsx';
import {Entrada} from './entrada.tsx';

/** La puerta cuando la Torre está conectada. Dentro de la app central nadie escribe su usuario: si la sesión se cerró, ella vuelve a abrirla. */
export function PorCentral({url, nombre, modo}: {url: string; nombre: string; modo: 'convivir' | 'avisar' | 'solo'}) {
  const [dentro, setDentro] = useState<boolean | null>(null);
  useEffect(() => {
    setDentro(estaDentro());
    if (estaDentro()) window.parent.postMessage({zeus: 'pase'}, url);
  }, [url]);
  if (dentro !== false) return <p className="mt-6 text-tinta-2" role="status">{dentro ? 'Abriendo…' : ''}</p>;
  return (
    <>
      {modo !== 'convivir' && (
        <div className="mt-6">
          <p className="text-tinta-2">Torre se abre desde {nombre}, junto con tus otras aplicaciones.</p>
          <a className="boton boton-marca boton-grande mt-4 w-full" href={url}>Ir a {nombre}</a>
        </div>
      )}
      {modo === 'solo' ? (
        <details className="mt-8">
          <summary className="enlace inline-block text-sm">Soy de Gerencia y no puedo entrar por ahí</summary>
          <div className="mt-5"><Entrada soloClave /></div>
        </details>
      ) : <div className="mt-6"><Entrada /></div>}
    </>
  );
}
