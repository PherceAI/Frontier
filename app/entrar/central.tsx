'use client';

import {useEffect, useState} from 'react';
import {accionClaveCentral} from '@/app/acciones.ts';
import {estaDentro} from '@/componentes/dentro.tsx';
import {Aviso, Avatar} from '@/componentes/ui.tsx';
import {usarAccion} from '@/componentes/usar-accion.ts';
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

/** Ya se sabe quién es: solo falta su clave, o crearla la primera vez. */
export function ClaveCentral({nombre, tiene}: {nombre: string; tiene: boolean}) {
  const {ocupado, aviso, correr, setAviso} = usarAccion();
  return (
    <form className="mt-6" onSubmit={(e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      const clave = String(f.get('clave'));
      if (!tiene && clave !== f.get('otra')) { setAviso({ok: false, texto: 'Las dos claves no son iguales.'}); return; }
      correr(() => accionClaveCentral(clave));
    }}>
      <p className="flex items-center gap-3"><Avatar nombre={nombre} className="size-10 text-sm" /><span className="min-w-0"><span className="block truncate font-medium">{nombre}</span><span className="block text-tinta-2">{tiene ? 'Escribe tu clave de Torre' : 'Crea tu clave de Torre'}</span></span></p>
      {!tiene && <p className="mt-4 text-tinta-2">Desde aquí se confirman eventos y pagos, por eso se protege con una clave tuya. Se crea una sola vez.</p>}
      <div className="mt-5 space-y-4">
        <div>
          <label className="etiqueta" htmlFor="clave">{tiene ? 'Clave' : 'Clave nueva, de 6 letras o números o más'}</label>
          <input id="clave" name="clave" className="campo" type="password" minLength={tiene ? undefined : 6} maxLength={100} autoComplete={tiene ? 'current-password' : 'new-password'} required />
        </div>
        {!tiene && (
          <div>
            <label className="etiqueta" htmlFor="otra">Escríbela otra vez</label>
            <input id="otra" name="otra" className="campo" type="password" maxLength={100} autoComplete="new-password" required />
          </div>
        )}
        <button className="boton boton-marca boton-grande w-full" disabled={ocupado}>{ocupado ? 'Entrando…' : tiene ? 'Entrar' : 'Guardar y entrar'}</button>
      </div>
      <Aviso aviso={aviso} />
      {tiene && <p className="mt-4 text-sm text-tinta-2">¿La olvidaste? Pide que te quiten Torre en el panel de accesos y te la vuelvan a dar: al entrar creas una nueva.</p>}
    </form>
  );
}
