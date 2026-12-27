'use client';

import {useState} from 'react';
import {accionTurno} from '@/app/acciones.ts';
import {Aviso} from '@/componentes/ui.tsx';
import {usarAccion} from '@/componentes/usar-accion.ts';

/** Un interruptor: encendido, los avisos de tu área te llegan a ti. Fuera de turno ocupa su propia fila para que no se olvide. */
export function Marcar({enTurno, deja}: {enTurno: boolean; deja: {id: string; titulo: string; plazo: string}[]}) {
  const [saliendo, setSaliendo] = useState(false);
  const [nota, setNota] = useState('');
  const {ocupado, aviso, correr} = usarAccion();
  const cambiar = () => (enTurno && deja.length ? setSaliendo(!saliendo) : correr(() => accionTurno(!enTurno)));
  return (
    <>
      <div className={enTurno ? '' : 'order-last mt-3 basis-full'}>
        <button type="button" role="switch" aria-checked={enTurno} aria-label="En turno" disabled={ocupado} onClick={cambiar}
          className={`flex items-center justify-between gap-3 text-left font-medium disabled:opacity-60 ${enTurno ? 'min-h-11 px-2' : 'min-h-12 w-full rounded-lg bg-papel px-3 text-tinta'}`}>
          {!enTurno && 'Toca para empezar tu turno'}
          <span className={`relative h-6 w-10 shrink-0 rounded-full transition-colors duration-150 ${enTurno ? 'bg-papel' : 'bg-apagado'}`} aria-hidden>
            <span className={`absolute top-0.5 left-0.5 size-5 rounded-full ${enTurno ? 'bg-verde' : 'bg-papel'} transition-transform duration-150 ${enTurno ? 'translate-x-4' : ''}`} />
          </span>
        </button>
        {!aviso?.ok && <Aviso aviso={aviso} />}
      </div>
      {/* Lo que vence antes de volver no se queda en el aire: pasa a quien siga, con una nota. */}
      {saliendo && enTurno && deja.length > 0 && (
        <form className="entra order-last mt-3 basis-full rounded-2xl bg-papel p-4 text-tinta" onSubmit={(e) => { e.preventDefault(); correr(() => accionTurno(false, nota), () => setSaliendo(false)); }}>
          <h2 className="text-lg">Antes de salir, {deja.length === 1 ? 'dejas 1 tarea' : `dejas ${deja.length} tareas`}</h2>
          <ul className="mt-2 grid gap-1">{deja.map((t) => <li key={t.id} className="flex justify-between gap-3 text-[0.8125rem]"><span className="font-medium">{t.titulo}</span><span className="shrink-0 text-tinta-2">{t.plazo}</span></li>)}</ul>
          <label className="etiqueta mt-3" htmlFor="relevo">¿Qué debe saber quien sigue?</label>
          <input id="relevo" className="campo" value={nota} maxLength={300} placeholder="Conté 80. Falta el estante alto" onChange={(e) => setNota(e.target.value)} />
          <div className="mt-3 flex gap-2"><button className="boton flex-1" disabled={ocupado}>{ocupado ? 'Guardando…' : 'Terminar turno'}</button><button type="button" className="boton boton-2 flex-1" onClick={() => setSaliendo(false)}>Sigo aquí</button></div>
        </form>
      )}
    </>
  );
}
