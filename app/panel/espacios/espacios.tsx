'use client';

import {useState} from 'react';
import {accionGuardarRecurso, accionQuitarRecurso} from '@/app/acciones.ts';
import {MapPinIcon, PlusIcon} from '@/componentes/iconos.ts';
import {Aviso, Vacio} from '@/componentes/ui.tsx';
import {usarAccion} from '@/componentes/usar-accion.ts';

interface Recurso {id: string; nombre: string; capacidad: number | null}

export function Espacios({uno, cantidad, recursos}: {uno: string; cantidad: string; recursos: Recurso[]}) {
  const [editando, setEditando] = useState<string | null>(null);
  const [quitando, setQuitando] = useState<string | null>(null);
  const [vez, setVez] = useState(0);
  const {ocupado, aviso, correr, setAviso} = usarAccion();

  const campos = (id: string, r?: Recurso) => (
    <>
      <div className="min-w-0 flex-1 basis-48"><label className="etiqueta" htmlFor={`nombre-${id}`}>Nombre</label><input id={`nombre-${id}`} name="nombre" className="campo" defaultValue={r?.nombre} maxLength={60} required /></div>
      <div className="w-36"><label className="etiqueta" htmlFor={`cabe-${id}`}>{cantidad}, máximo</label><input id={`cabe-${id}`} name="capacidad" className="campo" inputMode="numeric" pattern="[0-9]*" title="Solo números" maxLength={6} defaultValue={r?.capacidad ?? ''} placeholder="Sin límite" /></div>
    </>
  );
  const guardar = (e: React.FormEvent<HTMLFormElement>, id: string | null, listo: () => void) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const n = String(f.get('capacidad')).trim();
    correr(() => accionGuardarRecurso(id, String(f.get('nombre')), n ? Number(n) : null), listo);
  };

  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_24rem]">
      <div className="order-last">
        <form key={vez} className="hoja p-5" onSubmit={(e) => guardar(e, null, () => setVez(vez + 1))}>
          <h2 className="text-[0.9375rem]">Agregar: {uno.toLowerCase()}</h2>
          <div className="mt-4 flex flex-wrap gap-3">{campos('nuevo')}</div>
          <button className="boton mt-5 w-full" disabled={ocupado}><PlusIcon size={16} weight="bold" aria-hidden /> Agregar</button>
        </form>
        <Aviso aviso={aviso} />
      </div>
      {recursos.length ? (
        <ul className="hoja divide-y divide-linea">
          {recursos.map((r) => (
            <li key={r.id} className="px-5 py-3">
              {editando === r.id ? (
                <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => guardar(e, r.id, () => setEditando(null))}>
                  {campos(r.id, r)}
                  <div className="flex gap-2"><button className="boton" disabled={ocupado}>Guardar</button><button type="button" className="boton boton-2" onClick={() => { setEditando(null); setAviso(null); }}>Cancelar</button></div>
                </form>
              ) : (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-marca-suave text-marca-2" aria-hidden><MapPinIcon size={19} /></span>
                  <div className="min-w-0 flex-1 basis-40"><p className="font-medium break-words">{r.nombre}</p><p className="text-[0.8125rem] text-tinta-2">{r.capacidad ? `Hasta ${r.capacidad}` : 'Sin límite'}</p></div>
                  <div className="flex gap-2">
                    {quitando === r.id ? (
                      <>
                        <button className="boton boton-peligro boton-chico" disabled={ocupado} onClick={() => correr(() => accionQuitarRecurso(r.id), () => setQuitando(null))}>Sí, quitar</button>
                        <button className="boton boton-2 boton-chico" onClick={() => setQuitando(null)}>No</button>
                      </>
                    ) : (
                      <>
                        <button className="boton boton-2 boton-chico" aria-label={`Cambiar ${r.nombre}`} onClick={() => { setAviso(null); setEditando(r.id); }}>Cambiar</button>
                        <button className="boton boton-2 boton-chico" aria-label={`Quitar ${r.nombre}`} onClick={() => { setAviso(null); setQuitando(r.id); }}>Quitar</button>
                      </>
                    )}
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      ) : <Vacio titulo="Aún no hay ninguno">Agrega el primero para poder reservarlo.</Vacio>}
    </div>
  );
}
