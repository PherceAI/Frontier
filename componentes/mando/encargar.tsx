'use client';

import {useState} from 'react';
import {accionAprobar, accionAsignar, accionDevolver} from '@/app/acciones.ts';
import type {Alguien} from '@/nucleo/consultas.ts';
import {ArrowUUpLeftIcon, CheckIcon, UserPlusIcon} from '../iconos.ts';
import {Avatar, Aviso} from '../ui.tsx';
import {usarAccion} from '../usar-accion.ts';

/** Una acción que está a mano sin pedir atención. */
const QUIETO = 'mt-1 -ml-2 flex min-h-8 items-center gap-1.5 rounded-full px-2 text-[0.8125rem] font-medium text-marca transition-colors duration-100 hover:bg-marca-suave [@media(pointer:coarse)]:min-h-11';

/** Mover a alguien con un toque. Primero quien está en turno en el área; si no hay nadie, quien esté en la casa. */
export function Encargar({ids, area, gente, actual = null, alLograr}: {ids: string[]; area: string; gente: Alguien[]; actual?: string | null; alLograr?: (texto: string) => void}) {
  const [todos, setTodos] = useState(false);
  const {ocupado, aviso, correr} = usarAccion(alLograr);
  const libres = gente.filter((p) => p.nombre !== actual);
  const suyos = libres.filter((p) => p.areas.includes(area)).sort((a, b) => Number(b.enTurno) - Number(a.enTurno));
  const otros = libres.filter((p) => !p.areas.includes(area) && p.enTurno);
  const abrir = todos || !suyos.some((p) => p.enTurno);
  const lista = abrir ? [...suyos, ...otros] : suyos;
  if (!lista.length) return <p className="mt-3 text-[0.8125rem] text-tinta-2">No hay a quién encargársela. Agrega a alguien en Equipo.</p>;
  return (
    <div className="mt-3">
      <p className="mb-1.5 text-[0.8125rem] text-tinta-2">{actual ? 'Pasársela a' : 'Encargar a'}</p>
      <div className="flex flex-wrap gap-1.5">
        {lista.map((p) => (
          <button key={p.id} type="button" disabled={ocupado} onClick={() => correr(() => accionAsignar(ids, p.id))} aria-label={`Encargar a ${p.nombre}${p.enTurno ? ', en turno' : ', fuera de turno'}`}
            className="flex min-h-9 items-center gap-1.5 rounded-full border border-linea-2 bg-papel py-0.5 pr-3 pl-1 text-[0.8125rem] font-medium transition-colors duration-100 hover:border-marca hover:bg-marca-suave disabled:opacity-60 [@media(pointer:coarse)]:min-h-11">
            <span className={`relative ${p.enTurno ? '' : 'opacity-60'}`}><Avatar nombre={p.nombre} className="size-7 text-[0.6875rem]" />{p.enTurno && <span className="absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full border-2 border-papel bg-verde" aria-hidden />}</span>
            <span className={p.enTurno ? '' : 'text-tinta-2'}>{p.nombre.split(' ')[0]}</span>
          </button>
        ))}
        {!abrir && otros.length > 0 && <button type="button" onClick={() => setTodos(true)} className="min-h-9 rounded-full px-3 text-[0.8125rem] font-medium text-marca hover:bg-marca-suave [@media(pointer:coarse)]:min-h-11">De otra área</button>}
      </div>
      <Aviso aviso={aviso} />
    </div>
  );
}

/** Un botón pequeño que abre a quién encargarla, para donde hay muchas tareas juntas. */
export function BotonEncargar(p: {ids: string[]; area: string; gente: Alguien[]; actual?: string | null}) {
  const [abierto, setAbierto] = useState(false);
  return (
    <>
      <button type="button" aria-expanded={abierto} onClick={() => setAbierto(!abierto)} className={QUIETO}><UserPlusIcon size={15} aria-hidden /> {p.actual ? 'Cambiar de persona' : 'Encargar a alguien'}</button>
      {abierto && <div className="entra -mt-2"><Encargar {...p} /></div>}
    </>
  );
}

/** La segunda mirada: la foto está bien, o vuelve a quien la hizo con lo que falta por escrito. */
export function Revisar({id, titulo, fotos, pendiente = true, alLograr}: {id: string; titulo: string; fotos: string[]; pendiente?: boolean; alLograr?: (texto: string) => void}) {
  const [corrige, setCorrige] = useState(false);
  const [motivo, setMotivo] = useState('');
  const {ocupado, aviso, correr} = usarAccion(alLograr);
  if (!pendiente && !corrige) return <button type="button" onClick={() => setCorrige(true)} className={QUIETO}><ArrowUUpLeftIcon size={15} aria-hidden /> Pedir corrección</button>;
  return (
    <div className="mt-3">
      {pendiente && fotos[0] && (
        <a href={`/api/evidencias/${fotos[0]}`} target="_blank" rel="noreferrer" className="block">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/api/evidencias/${fotos[0]}`} alt={`Foto de ${titulo}`} className="max-h-64 w-full rounded-2xl border border-linea object-cover" />
        </a>
      )}
      {corrige ? (
        <form className="entra mt-3" onSubmit={(e) => { e.preventDefault(); correr(() => accionDevolver(id, motivo), () => setCorrige(false)); }}>
          <label className="etiqueta" htmlFor={`c-${id}`}>¿Qué falta?</label>
          <input id={`c-${id}`} className="campo" value={motivo} maxLength={300} placeholder="Falta la última fila" onChange={(e) => setMotivo(e.target.value)} autoFocus required />
          <div className="mt-2 flex gap-2"><button className="boton boton-chico" disabled={ocupado || !motivo.trim()}>{ocupado ? 'Enviando…' : 'Pedir que lo corrija'}</button><button type="button" className="boton boton-2 boton-chico" onClick={() => setCorrige(false)}>Volver</button></div>
        </form>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className="boton boton-chico" disabled={ocupado} onClick={() => correr(() => accionAprobar(id))}><CheckIcon size={15} weight="bold" aria-hidden /> Está bien</button>
          <button type="button" className="boton boton-2 boton-chico" disabled={ocupado} onClick={() => setCorrige(true)}><ArrowUUpLeftIcon size={15} aria-hidden /> Falta algo</button>
        </div>
      )}
      <Aviso aviso={aviso} />
    </div>
  );
}
