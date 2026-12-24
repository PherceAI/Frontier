'use client';

import {useEffect, useState} from 'react';
import {accionClave, accionPin} from '@/app/acciones.ts';
import {Aviso} from '@/componentes/ui.tsx';
import {usarAccion} from '@/componentes/usar-accion.ts';

const RECUERDA = 'torre.entrada';

export function Entrada({soloClave = false}: {soloClave?: boolean}) {
  const [modo, setModo] = useState<'pin' | 'clave'>(soloClave ? 'clave' : 'pin');
  const [codigo, setCodigo] = useState('');
  const [usuario, setUsuario] = useState('');
  const {ocupado, aviso, correr, setAviso} = usarAccion();

  // El teléfono recuerda la empresa y el usuario; el PIN, nunca.
  useEffect(() => {
    try {
      const g = JSON.parse(localStorage.getItem(RECUERDA) ?? '{}');
      setCodigo(g.codigo ?? '');
      setUsuario(g.usuario ?? '');
    } catch {}
  }, []);

  const pestana = (m: typeof modo, texto: string) => (
    <button type="button" aria-pressed={modo === m} onClick={() => { setModo(m); setAviso(null); }}
      className={`min-h-9 flex-1 rounded-md text-[0.8125rem] font-medium transition-colors duration-100 [@media(pointer:coarse)]:min-h-11 ${modo === m ? 'bg-papel text-tinta' : 'text-tinta-2 hover:text-tinta'}`}>
      {texto}
    </button>
  );

  return (
    <>
      {!soloClave && <div className="flex gap-1 rounded-lg bg-gris p-1">
        {pestana('pin', 'Soy del equipo')}
        {pestana('clave', 'Dueño o Gerencia')}
      </div>}
      {modo === 'pin' ? (
        <form key="pin" className="mt-6 space-y-4" onSubmit={(e) => {
          e.preventDefault();
          const pin = String(new FormData(e.currentTarget).get('pin'));
          try { localStorage.setItem(RECUERDA, JSON.stringify({codigo, usuario})); } catch {}
          correr(() => accionPin(codigo, usuario, pin));
        }}>
          <div>
            <label className="etiqueta" htmlFor="codigo">Empresa</label>
            <input id="codigo" className="campo" value={codigo} onChange={(e) => setCodigo(e.target.value)} autoCapitalize="none" autoCorrect="off" required />
          </div>
          <div>
            <label className="etiqueta" htmlFor="usuario">Usuario o teléfono</label>
            <input id="usuario" className="campo" value={usuario} onChange={(e) => setUsuario(e.target.value)} autoCapitalize="none" autoCorrect="off" autoComplete="username" required />
          </div>
          <div>
            <label className="etiqueta" htmlFor="pin">PIN</label>
            <input id="pin" name="pin" className="campo !text-lg tracking-[0.4em]" type="password" inputMode="numeric" pattern="[0-9]{4}" maxLength={4}
              title="4 números" autoComplete="off" required />
          </div>
          <button className="boton boton-marca boton-grande w-full" disabled={ocupado}>{ocupado ? 'Entrando…' : 'Entrar'}</button>
          <p className="text-sm text-tinta-2">¿Olvidaste tu PIN? Gerencia te da uno nuevo en segundos.</p>
        </form>
      ) : (
        <form key="clave" className="mt-6 space-y-4" onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          correr(() => accionClave(String(f.get('correo')), String(f.get('clave'))));
        }}>
          <div>
            <label className="etiqueta" htmlFor="correo">Correo</label>
            <input id="correo" name="correo" className="campo" type="email" autoComplete="email" required />
          </div>
          <div>
            <label className="etiqueta" htmlFor="clave">Clave</label>
            <input id="clave" name="clave" className="campo" type="password" autoComplete="current-password" required />
          </div>
          <button className="boton boton-marca boton-grande w-full" disabled={ocupado}>{ocupado ? 'Entrando…' : 'Entrar'}</button>
        </form>
      )}
      <Aviso aviso={aviso} />
    </>
  );
}
