'use client';

import {useState} from 'react';
import {accionActivo, accionCrearEmpleado, accionCrearEnlace, accionNuevoPin} from '@/app/acciones.ts';
import {Aviso, Vacio} from '@/componentes/ui.tsx';
import {usarAccion} from '@/componentes/usar-accion.ts';

interface Persona {id: string; nombre: string; usuario: string; activo: boolean; enTurno: boolean; areas: string[]}
interface Acceso {id: string; nombre: string; usuario: string; pin?: string; enlace?: string}

export function Equipo({codigo, gente, areas}: {codigo: string; gente: Persona[]; areas: {id: string; nombre: string}[]}) {
  const [nombre, setNombre] = useState('');
  const [usuario, setUsuario] = useState('');
  const [elegidas, setElegidas] = useState<string[]>([]);
  const [acceso, setAcceso] = useState<Acceso | null>(null);
  const [baja, setBaja] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);
  const {ocupado, aviso, correr} = usarAccion();

  const mostrar = (a: Acceso) => { setCopiado(false); setAcceso(a); };
  const enlace = (p: {id: string; nombre: string; usuario: string}, pin?: string) =>
    correr(() => accionCrearEnlace(p.id), (d) => d && mostrar({id: p.id, nombre: p.nombre, usuario: p.usuario, pin, enlace: location.origin + d.ruta}));

  return (
    <>
      <form className="hoja p-5" onSubmit={(e) => {
        e.preventDefault();
        correr(() => accionCrearEmpleado(nombre, usuario, elegidas), (d) => { if (d) { mostrar({...d, usuario: usuario.trim().toLowerCase()}); setNombre(''); setUsuario(''); setElegidas([]); } });
      }}>
        <h2 className="text-lg">Agregar a alguien</h2>
        <div className="mt-3 grid gap-4 md:grid-cols-2">
          <div><label className="etiqueta" htmlFor="nombre">Nombre</label><input id="nombre" className="campo" value={nombre} maxLength={80} onChange={(e) => setNombre(e.target.value)} required /></div>
          <div><label className="etiqueta" htmlFor="usuario">Usuario corto o teléfono</label><input id="usuario" className="campo" value={usuario} maxLength={40} autoCapitalize="none" onChange={(e) => setUsuario(e.target.value)} required /></div>
        </div>
        <fieldset className="mt-4">
          <legend className="etiqueta">Áreas que cubre</legend>
          <div className="flex flex-wrap gap-2">
            {areas.map((a) => (
              <label key={a.id} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-[#8a9aab] px-3 has-checked:border-accion has-checked:bg-[#e4ebf3] has-checked:font-bold">
                <input type="checkbox" className="size-4" checked={elegidas.includes(a.id)} onChange={(e) => setElegidas(e.target.checked ? [...elegidas, a.id] : elegidas.filter((x) => x !== a.id))} />
                {a.nombre}
              </label>
            ))}
          </div>
        </fieldset>
        <button className="boton mt-4" disabled={ocupado || !elegidas.length}>{ocupado ? 'Guardando…' : 'Agregar y crear PIN'}</button>
        <Aviso aviso={aviso} />
      </form>

      <div aria-live="polite">
        {acceso && (
          <div className="mt-4 rounded-lg bg-accion p-5 text-white">
            <p className="text-lg font-bold">Acceso de {acceso.nombre}</p>
            {acceso.pin && <p className="mt-1">Empresa <b>{codigo}</b>, usuario <b>{acceso.usuario}</b>, PIN <b className="text-2xl tracking-[0.2em]">{acceso.pin}</b></p>}
            {acceso.enlace && <p className="mt-2 text-sm break-all">{acceso.enlace}</p>}
            <p className="mt-1 text-sm text-white/80">{acceso.enlace ? 'El enlace sirve una vez y vence en 24 horas.' : 'Anótalo ahora: no se vuelve a mostrar.'}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {acceso.enlace
                ? <button className="boton boton-2" onClick={() => navigator.clipboard.writeText(acceso.enlace!).then(() => setCopiado(true), () => {})}>{copiado ? 'Copiado' : 'Copiar enlace'}</button>
                : <button className="boton boton-2" disabled={ocupado} onClick={() => enlace(acceso, acceso.pin)}>Crear enlace para enviar</button>}
              <button className="min-h-11 rounded-md px-4 font-bold hover:bg-white/10" onClick={() => setAcceso(null)}>Cerrar</button>
            </div>
          </div>
        )}
      </div>

      {gente.length ? (
        <ul className="hoja mt-6 divide-y divide-linea">
          {gente.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
              <div className={p.activo ? '' : 'text-tinta-2'}>
                <p><b>{p.nombre}</b> {p.enTurno && <span className="ml-1 rounded bg-verde-suave px-2 py-0.5 text-sm font-bold text-verde">En turno</span>}{!p.activo && ' (de baja)'}</p>
                <p className="text-sm text-tinta-2">{p.usuario}. {p.areas.join(', ')}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {p.activo ? (baja === p.id ? (
                  <>
                    <button className="boton boton-peligro" disabled={ocupado} onClick={() => correr(() => accionActivo(p.id, false), () => setBaja(null))}>Sí, dar de baja</button>
                    <button className="boton boton-2" onClick={() => setBaja(null)}>No</button>
                  </>
                ) : (
                  <>
                    <button className="boton boton-2" aria-label={`PIN nuevo para ${p.nombre}`} disabled={ocupado} onClick={() => correr(() => accionNuevoPin(p.id), (d) => d && mostrar({id: p.id, nombre: p.nombre, usuario: p.usuario, pin: d.pin}))}>PIN nuevo</button>
                    <button className="boton boton-2" aria-label={`Enlace para ${p.nombre}`} disabled={ocupado} onClick={() => enlace(p)}>Enlace</button>
                    <button className="boton boton-peligro" aria-label={`Dar de baja a ${p.nombre}`} onClick={() => setBaja(p.id)}>Dar de baja</button>
                  </>
                )) : <button className="boton boton-2" disabled={ocupado} onClick={() => correr(() => accionActivo(p.id, true))}>Reactivar</button>}
              </div>
            </li>
          ))}
        </ul>
      ) : <div className="mt-6"><Vacio titulo="Aún no hay nadie">Agrega a la primera persona y recibirá su PIN.</Vacio></div>}
    </>
  );
}
