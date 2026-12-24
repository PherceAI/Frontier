'use client';

import {useState} from 'react';
import {accionGuardarRutina} from '@/app/acciones.ts';
import {CameraIcon} from '@/componentes/iconos.ts';
import {Pasos, PILDORA, type AreaElegible} from '@/componentes/orden.tsx';
import {Aviso} from '@/componentes/ui.tsx';
import {usarAccion} from '@/componentes/usar-accion.ts';
import type {Alguien} from '@/nucleo/consultas.ts';

export interface RutinaVista {
  id: string; titulo: string; detalle: string | null; areaId: string; area: string; areaClave: string; usuarioId: string | null; persona: string | null;
  evidencia: 'confirmacion' | 'numero' | 'foto'; puntos: string[]; critica: boolean; dias: number[]; desde: string; hasta: string; activa: boolean;
}
export type Ejemplo = Pick<RutinaVista, 'titulo' | 'area' | 'areaId' | 'evidencia' | 'puntos' | 'dias' | 'desde' | 'hasta'>;

/** Primero el lunes, como en cualquier horario colgado en la pared. */
const SEMANA: [number, string, string][] = [[1, 'L', 'lunes'], [2, 'M', 'martes'], [3, 'X', 'miércoles'], [4, 'J', 'jueves'], [5, 'V', 'viernes'], [6, 'S', 'sábado'], [0, 'D', 'domingo']];

export function Rutina({inicial, areas, gente, alLograr}: {inicial: Partial<RutinaVista>; areas: AreaElegible[]; gente: Alguien[]; alLograr: (t: string) => void}) {
  const [titulo, setTitulo] = useState(inicial.titulo ?? '');
  const [detalle, setDetalle] = useState(inicial.detalle ?? '');
  const [areaId, setAreaId] = useState(inicial.areaId ?? '');
  const [usuarioId, setUsuarioId] = useState<string | null>(inicial.usuarioId ?? null);
  const [dias, setDias] = useState<number[]>(inicial.dias ?? [0, 1, 2, 3, 4, 5, 6]);
  const [desde, setDesde] = useState(inicial.desde ?? '08:00');
  const [hasta, setHasta] = useState(inicial.hasta ?? '10:00');
  const [foto, setFoto] = useState(inicial.evidencia === 'foto');
  const [critica, setCritica] = useState(inicial.critica ?? false);
  const [puntos, setPuntos] = useState<string[]>(inicial.puntos ?? []);
  const {ocupado, aviso, correr} = usarAccion(alLograr);
  const clave = areas.find((a) => a.id === areaId)?.clave;
  return (
    <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); correr(() => accionGuardarRutina({id: inicial.id ?? null, titulo, detalle, areaId, usuarioId, evidencia: foto ? 'foto' : 'confirmacion', puntos: foto ? [] : puntos, critica, dias, desde, hasta})); }}>
      <div><label className="etiqueta" htmlFor="r-que">Qué se hace</label><input id="r-que" className="campo" value={titulo} maxLength={120} placeholder="Revisar la piscina" onChange={(e) => setTitulo(e.target.value)} required /></div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div><label className="etiqueta" htmlFor="r-area">Área</label><select id="r-area" className="campo" value={areaId} onChange={(e) => { setAreaId(e.target.value); setUsuarioId(null); }} required><option value="" disabled>Elige un área</option>{areas.map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}</select></div>
        <div><label className="etiqueta" htmlFor="r-quien">Persona</label><select id="r-quien" className="campo" value={usuarioId ?? ''} onChange={(e) => setUsuarioId(e.target.value || null)}><option value="">Quien esté en turno</option>{gente.filter((p) => clave && p.areas.includes(clave)).map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></div>
      </div>
      <fieldset>
        <legend className="etiqueta">Días</legend>
        <div className="grid grid-cols-7 gap-1.5">{SEMANA.map(([n, letra, nombre]) => <button key={n} type="button" aria-pressed={dias.includes(n)} aria-label={nombre} className={`${PILDORA} justify-center !px-0`} onClick={() => setDias(dias.includes(n) ? dias.filter((x) => x !== n) : [...dias, n])}>{letra}</button>)}</div>
      </fieldset>
      <div className="grid grid-cols-2 gap-2">
        <div><label className="etiqueta" htmlFor="r-desde">Aparece a las</label><input id="r-desde" type="time" className="campo" value={desde} onChange={(e) => setDesde(e.target.value)} required /></div>
        <div><label className="etiqueta" htmlFor="r-hasta">Debe estar a las</label><input id="r-hasta" type="time" className="campo" value={hasta} onChange={(e) => setHasta(e.target.value)} required /></div>
      </div>
      {hasta < desde && <p className="-mt-2 text-[0.8125rem] text-tinta-2">Termina al día siguiente.</p>}
      <div className="flex flex-wrap gap-1.5">
        <button type="button" aria-pressed={foto} className={PILDORA} onClick={() => setFoto(!foto)}><CameraIcon size={16} aria-hidden /> Se cierra con foto</button>
        <button type="button" aria-pressed={critica} className={PILDORA} onClick={() => setCritica(!critica)}>Importante</button>
      </div>
      {!foto && <Pasos puntos={puntos} cambiar={setPuntos} id="rutina" />}
      <div><label className="etiqueta" htmlFor="r-det">Detalles, si hacen falta</label><textarea id="r-det" className="campo min-h-20 py-2" value={detalle} maxLength={400} onChange={(e) => setDetalle(e.target.value)} /></div>
      <Aviso aviso={aviso} />
      <button className="boton boton-grande" disabled={ocupado || !titulo.trim() || !areaId || !dias.length}>{ocupado ? 'Guardando…' : 'Guardar rutina'}</button>
    </form>
  );
}
