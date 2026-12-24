'use client';

import Link from 'next/link';
import {useEffect, useRef, useState} from 'react';
import {accionLeerAvisos} from '@/app/acciones.ts';
import {activarPush, estadoPush, type EstadoPush} from '@/lib/push-cliente.ts';
import {usarDentro} from './dentro.tsx';
import {BellIcon, BellRingingIcon, XIcon} from './iconos.ts';
import {IconoNivel} from './ui.tsx';

export interface AvisoVisto {id: string; nivel: 1 | 2 | 3; titulo: string; texto: string; hace: string; nuevo: boolean; operacionId: string | null}

const AYUDA: Record<Exclude<EstadoPush, 'activos' | 'apagados'>, string> = {
  instalar: 'Para recibir avisos en tu iPhone, toca Compartir y luego «Agregar a inicio». Después abre Torre desde ese ícono.',
  bloqueados: 'Este dispositivo tiene bloqueados los avisos de Torre. Actívalos en los ajustes del navegador.',
  'no-hay': 'Este navegador no recibe avisos. Los verás siempre aquí.',
};

/** Enciende los avisos del teléfono. Solo pide permiso cuando la persona toca el botón. */
function Activar() {
  const [estado, setEstado] = useState<EstadoPush | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [fallo, setFallo] = useState(false);
  useEffect(() => { estadoPush().then(setEstado, () => setEstado('no-hay')); }, []);
  if (!estado) return null;
  if (estado === 'activos') return <p className="flex items-center gap-2.5 rounded-2xl bg-verde-suave px-4 py-3 text-sm font-medium text-verde-tinta"><BellRingingIcon size={18} weight="regular" aria-hidden /> Este equipo recibe los avisos, aunque Torre esté cerrada.</p>;
  if (estado !== 'apagados') return <p className="rounded-2xl bg-suave px-4 py-3 text-sm text-tinta-2">{AYUDA[estado]}</p>;
  return (
    <div className="rounded-2xl border border-linea p-4">
      <p className="font-semibold">Que te avise aunque no estés mirando</p>
      <p className="mt-1 text-sm text-tinta-2">Solo lo que te toca. De noche, solo si estás en turno o es urgente.</p>
      <button className="boton mt-3 w-full" disabled={ocupado} onClick={() => { setOcupado(true); setFallo(false); activarPush().then(setEstado, () => setFallo(true)).finally(() => setOcupado(false)); }}>{ocupado ? 'Activando…' : 'Activar avisos'}</button>
      {fallo && <p className="mt-3 text-sm" role="alert">No se pudo activar en este navegador. Prueba con Chrome, o instala Torre en tu pantalla de inicio.</p>}
    </div>
  );
}

export function Campana({avisos, empleado = false}: {avisos: AvisoVisto[]; empleado?: boolean}) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const [abierta, setAbierta] = useState(false);
  const dentro = usarDentro();
  const nuevos = avisos.filter((a) => a.nuevo).length;
  const cerrar = () => dialogo.current?.close();
  return (
    <>
      <button type="button" aria-label={nuevos ? `Avisos, ${nuevos} sin leer` : 'Avisos'} onClick={() => { dialogo.current?.showModal(); setAbierta(true); }}
        className="boton boton-icono relative">
        <BellIcon size={20} weight="regular" aria-hidden />
        {nuevos > 0 && <span className="absolute top-0 right-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-rojo px-1 text-[0.6875rem] leading-none font-medium text-white" aria-hidden>{Math.min(nuevos, 9)}{nuevos > 9 ? '+' : ''}</span>}
      </button>
      {/* En el teléfono sube desde abajo; en computadora entra por la derecha. Al cerrar queda todo leído. */}
      <dialog ref={dialogo} aria-label="Avisos" onClick={(e) => e.target === e.currentTarget && cerrar()} onClose={() => { setAbierta(false); if (nuevos) void accionLeerAvisos(); }}
        className="claro cajon fixed inset-x-0 top-auto bottom-0 m-0 max-h-[86dvh] w-full max-w-none overflow-y-auto overscroll-contain rounded-t-3xl bg-papel text-tinta sm:inset-y-2 sm:right-2 sm:left-auto sm:max-h-none sm:w-[23rem] sm:rounded-3xl">
        <div className="sticky top-0 z-10 flex items-center justify-between bg-papel px-5 pt-5 pb-3">
          <h2 className="text-base">Avisos</h2>
          <button type="button" aria-label="Cerrar" className="boton boton-icono" onClick={cerrar}><XIcon size={18} weight="bold" aria-hidden /></button>
        </div>
        <div className="px-5 pb-8">
          {abierta && !dentro && <Activar />}
          {avisos.length ? (
            <ul className="mt-3 divide-y divide-linea">
              {avisos.map((a) => {
                const cuerpo = (
                  <>
                    <IconoNivel nivel={a.nivel === 3 ? 'rojo' : a.nivel === 2 ? 'naranja' : 'amarillo'} className="size-7" tamano={15} />
                    <span className="min-w-0 flex-1"><span className="block leading-snug font-medium">{a.titulo}{a.nuevo && <span className="ml-2 inline-block size-1.5 rounded-full bg-marca align-middle"><span className="sr-only">Nuevo</span></span>}</span><span className="mt-0.5 block text-sm text-tinta-2">{a.texto}</span><span className="mt-1 block text-[0.8125rem] text-tinta-3">{a.hace}</span></span>
                  </>
                );
                return <li key={a.id}>{a.operacionId && !empleado ? <Link href={`/panel/eventos/${a.operacionId}`} className="flex gap-3.5 py-4" onClick={cerrar}>{cuerpo}</Link> : <div className="flex gap-3.5 py-4">{cuerpo}</div>}</li>;
              })}
            </ul>
          ) : <p className="py-10 text-center text-tinta-2">Todavía no hay avisos. Torre te escribe solo cuando hace falta.</p>}
        </div>
      </dialog>
    </>
  );
}
