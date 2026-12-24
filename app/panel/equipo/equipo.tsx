'use client';

import {useEffect, useRef, useState} from 'react';
import {accionActivo, accionAreas, accionCrearEmpleado, accionCrearEnlace, accionNuevoPin} from '@/app/acciones.ts';
import {iconoDeArea, tono} from '@/componentes/area.tsx';
import {PlusIcon} from '@/componentes/iconos.ts';
import {Aviso, Avatar, Vacio} from '@/componentes/ui.tsx';
import {enumerar} from '@/lib/cambios.ts';
import {usarAccion} from '@/componentes/usar-accion.ts';

interface Persona {id: string; nombre: string; usuario: string; activo: boolean; enTurno: boolean; telefono: boolean; areas: string[]; hechas: number; aTiempo: number}
interface Acceso {id: string; nombre: string; usuario: string; pin?: string; enlace?: string}

interface Area {id: string; clave: string; nombre: string}

function Areas({areas, elegidas, cambiar}: {areas: Area[]; elegidas: string[]; cambiar: (ids: string[]) => void}) {
  return (
    <div className="flex flex-wrap gap-2">
      {areas.map((a) => {
        const Dibujo = iconoDeArea(a.clave);
        return (
          <label key={a.id} className="opcion min-h-9 !gap-1.5 px-2.5 text-[0.8125rem] [@media(pointer:coarse)]:min-h-11">
            <input type="checkbox" className="sr-only" checked={elegidas.includes(a.id)} onChange={(e) => cambiar(e.target.checked ? [...elegidas, a.id] : elegidas.filter((x) => x !== a.id))} />
            <span style={tono(a.clave)} className="tono text-(--tono)"><Dibujo size={16} aria-hidden /></span> {a.nombre}
          </label>
        );
      })}
    </div>
  );
}

export function Equipo({codigo, gente, areas, central, solas}: {codigo: string; gente: Persona[]; areas: Area[]; central: {url: string; nombre: string} | null; solas: string[]}) {
  const claveDe = (area: string) => areas.find((a) => a.nombre === area)?.clave ?? '';
  const [nombre, setNombre] = useState('');
  const [usuario, setUsuario] = useState('');
  const [elegidas, setElegidas] = useState<string[]>([]);
  const [acceso, setAcceso] = useState<Acceso | null>(null);
  const [baja, setBaja] = useState<string | null>(null);
  const [cubre, setCubre] = useState<{id: string; ids: string[]} | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [abierto, setAbierto] = useState(!gente.length);
  const tarjeta = useRef<HTMLDivElement>(null);
  const {ocupado, aviso, correr} = usarAccion();

  const mostrar = (a: Acceso) => { setCopiado(false); setAcceso(a); };
  const enlace = (p: {id: string; nombre: string; usuario: string}, pin?: string) =>
    correr(() => accionCrearEnlace(p.id), (d) => d && mostrar({id: p.id, nombre: p.nombre, usuario: p.usuario, pin, enlace: location.origin + d.ruta}));

  // En el teléfono el acceso sale arriba de la lista: lo trae a la vista.
  useEffect(() => {
    if (acceso) tarjeta.current?.scrollIntoView({block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'});
  }, [acceso]);

  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_21rem]">
      <div className={central ? 'order-last' : 'xl:order-2'}>
        <div aria-live="polite">
          {acceso && (
            <div ref={tarjeta} className="entra hoja mb-5 p-4">
              <p className="font-semibold">Acceso de {acceso.nombre}</p>
              {acceso.pin && (
                <dl className="mt-4 grid grid-cols-3 gap-3 text-sm">
                  <div><dt className="text-tinta-2">Empresa</dt><dd className="mt-0.5 font-medium break-all">{codigo}</dd></div>
                  <div><dt className="text-tinta-2">Usuario</dt><dd className="mt-0.5 font-medium break-all">{acceso.usuario}</dd></div>
                  <div><dt className="text-tinta-2">PIN</dt><dd className="text-xl leading-tight font-semibold tracking-[0.12em]">{acceso.pin}</dd></div>
                </dl>
              )}
              {acceso.enlace && <p className="mt-4 rounded-xl bg-suave px-3 py-2 text-[0.8125rem] break-all">{acceso.enlace}</p>}
              <p className="mt-3 text-sm text-tinta-2">{acceso.enlace ? 'El enlace sirve una vez y vence en 24 horas.' : 'Anótalo ahora: no se vuelve a mostrar.'}</p>
              <div className="mt-5 flex flex-wrap gap-2">
                {acceso.enlace
                  ? <button className="boton boton-2" onClick={() => navigator.clipboard.writeText(acceso.enlace!).then(() => setCopiado(true), () => {})}>{copiado ? 'Copiado' : 'Copiar enlace'}</button>
                  : <button className="boton boton-2" disabled={ocupado} onClick={() => enlace(acceso, acceso.pin)}>Crear enlace</button>}
                <button className="boton boton-2" onClick={() => setAcceso(null)}>Cerrar</button>
              </div>
            </div>
          )}
        </div>
        {!central && <>
        {!abierto && <button className="boton boton-grande w-full xl:hidden" onClick={() => setAbierto(true)}><PlusIcon size={18} weight="bold" aria-hidden /> Agregar a alguien</button>}
        </>}
        {central ? (
          <div className="hoja p-5">
            <h2 className="text-[0.9375rem]">¿Falta alguien?</h2>
            <p className="mt-2 text-tinta-2">Dale Torre desde el panel de {central.nombre} y aparece aquí. Luego elige qué áreas cubre.</p>
            <a className="boton boton-2 mt-4 w-full" href={`${central.url}/panel`} target="_top">Abrir el panel</a>
          </div>
        ) : <form className={`hoja p-5 ${abierto ? '' : 'max-xl:hidden'}`} onSubmit={(e) => {
          e.preventDefault();
          correr(() => accionCrearEmpleado(nombre, usuario, elegidas), (d) => { if (d) { mostrar({...d, usuario: usuario.trim().toLowerCase()}); setNombre(''); setUsuario(''); setElegidas([]); setAbierto(false); } });
        }}>
          <h2 className="text-[0.9375rem]">Agregar a alguien</h2>
          <div className="mt-5 grid gap-4">
            <div><label className="etiqueta" htmlFor="nombre">Nombre</label><input id="nombre" className="campo" value={nombre} maxLength={80} onChange={(e) => setNombre(e.target.value)} required /></div>
            <div><label className="etiqueta" htmlFor="usuario">Usuario corto o teléfono</label><input id="usuario" className="campo" value={usuario} maxLength={40} autoCapitalize="none" onChange={(e) => setUsuario(e.target.value)} required /></div>
          </div>
          <fieldset className="mt-5">
            <legend className="etiqueta">Áreas que cubre</legend>
            <Areas areas={areas} elegidas={elegidas} cambiar={setElegidas} />
          </fieldset>
          <button className="boton mt-6 w-full" disabled={ocupado || !elegidas.length}>{ocupado ? 'Guardando…' : 'Agregar y crear PIN'}</button>
        </form>}
        {solas.length > 0 && gente.length > 0 && <p className="hoja mt-5 p-5 text-tinta-2"><span className="font-medium text-tinta">Nadie cubre {enumerar(solas, 12)}.</span> Si un evento les deja tareas, le llegan a Gerencia para que las encargue.</p>}
        <Aviso aviso={aviso} />
      </div>

      {gente.length ? (
        <ul className="hoja divide-y divide-linea">
          {gente.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-3">
              <span className={`relative ${p.activo ? '' : 'opacity-50'}`}>
                <Avatar nombre={p.nombre} className="size-10 text-[0.8125rem]" />
                {p.enTurno && <span className="absolute -right-0.5 -bottom-0.5 size-3 rounded-full border-2 border-papel bg-verde" aria-hidden />}
              </span>
              <div className="min-w-0 flex-1 basis-36">
                <p className={`font-medium ${p.activo ? '' : 'text-tinta-2'}`}>{p.nombre}</p>
                <p className={`text-[0.8125rem] ${p.enTurno ? 'text-verde-tinta' : 'text-tinta-2'}`}>{p.activo ? (p.enTurno ? 'En turno' : 'Fuera de turno') : 'De baja'}</p>
                {p.activo && p.hechas > 0 && <p className="text-[0.8125rem] text-tinta-2">{p.aTiempo} de {p.hechas} a tiempo</p>}
                {p.activo && !p.telefono && !central && <p className="text-[0.8125rem] text-tinta-3">Sin avisos en el teléfono</p>}
              </div>
              <ul className={`flex flex-1 basis-52 flex-wrap gap-1.5 text-sm ${p.activo ? '' : 'opacity-50'}`}>{p.activo && !p.areas.length && <li className="pastilla bg-naranja-suave text-naranja-tinta">Elige sus áreas</li>}{p.areas.map((a) => <li key={a} style={tono(claveDe(a))} className="tono ficha pastilla">{(() => { const Area = iconoDeArea(claveDe(a)); return <Area size={14} aria-hidden />; })()}{a}</li>)}</ul>
              <div className={`flex flex-wrap gap-2 lg:flex-nowrap lg:justify-end ${central ? '' : 'lg:w-[21.5rem]'}`}>
                {p.activo && baja !== p.id && <button className="boton boton-2 boton-chico" aria-expanded={cubre?.id === p.id} aria-label={`Áreas de ${p.nombre}`} onClick={() => setCubre(cubre?.id === p.id ? null : {id: p.id, ids: areas.filter((a) => p.areas.includes(a.nombre)).map((a) => a.id)})}>Áreas</button>}
                {central ? null : p.activo ? (baja === p.id ? (
                  <>
                    <button className="boton boton-peligro boton-chico" disabled={ocupado} onClick={() => correr(() => accionActivo(p.id, false), () => setBaja(null))}>Sí, dar de baja</button>
                    <button className="boton boton-2 boton-chico" onClick={() => setBaja(null)}>No</button>
                  </>
                ) : (
                  <>
                    <button className="boton boton-2 boton-chico" aria-label={`PIN nuevo para ${p.nombre}`} disabled={ocupado} onClick={() => correr(() => accionNuevoPin(p.id), (d) => d && mostrar({id: p.id, nombre: p.nombre, usuario: p.usuario, pin: d.pin}))}>PIN nuevo</button>
                    <button className="boton boton-2 boton-chico" aria-label={`Enlace para ${p.nombre}`} disabled={ocupado} onClick={() => enlace(p)}>Enlace</button>
                    <button className="min-h-8 rounded-xl px-2.5 text-[0.8125rem] text-tinta-2 transition-colors hover:bg-rojo-suave hover:text-rojo-tinta" aria-label={`Dar de baja a ${p.nombre}`} onClick={() => setBaja(p.id)}>Dar de baja</button>
                  </>
                )) : <button className="boton boton-2 boton-chico" disabled={ocupado} onClick={() => correr(() => accionActivo(p.id, true))}>Reactivar</button>}
              </div>
              {cubre?.id === p.id && (
                <form className="entra basis-full rounded-2xl bg-suave p-4" onSubmit={(e) => { e.preventDefault(); correr(() => accionAreas(p.id, cubre.ids), () => setCubre(null)); }}>
                  <p className="etiqueta">Áreas que cubre {p.nombre.split(' ')[0]}</p>
                  <Areas areas={areas} elegidas={cubre.ids} cambiar={(ids) => setCubre({id: p.id, ids})} />
                  <div className="mt-4 flex gap-2"><button className="boton" disabled={ocupado || !cubre.ids.length}>{ocupado ? 'Guardando…' : 'Guardar'}</button><button type="button" className="boton boton-2" onClick={() => setCubre(null)}>Cancelar</button></div>
                </form>
              )}
            </li>
          ))}
        </ul>
      ) : <Vacio titulo="Aún no hay nadie">{central ? `Dale Torre a la primera persona desde el panel de ${central.nombre}.` : 'Agrega a la primera persona y recibirá su PIN.'}</Vacio>}
    </div>
  );
}
