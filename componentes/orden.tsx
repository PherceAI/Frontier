'use client';

import {useState} from 'react';
import {accionEncargar} from '@/app/acciones.ts';
import {aUtc, cuando, fechaLocal, horaLocal, sumarDias} from '@/lib/fechas.ts';
import type {Alguien} from '@/nucleo/consultas.ts';
import {IconoArea} from './area.tsx';
import {CameraIcon, PaperPlaneTiltIcon, PlusIcon, XIcon} from './iconos.ts';
import {Avatar, Aviso} from './ui.tsx';
import {usarAccion} from './usar-accion.ts';

export interface AreaElegible {id: string; clave: string; nombre: string}
export interface Inicial {
  titulo?: string;
  detalle?: string;
  areaId?: string | null;
  usuarioId?: string | null;
  venceEn?: Date | null;
  evidencia?: 'confirmacion' | 'foto';
  critica?: boolean;
  origen?: string | null;
}

export const PILDORA = 'inline-flex min-h-9 items-center gap-1.5 rounded-full border border-linea-2 px-3 text-[0.8125rem] font-medium transition-colors duration-100 hover:border-marca aria-pressed:border-marca aria-pressed:bg-marca-suave aria-pressed:text-marca-2 disabled:opacity-60 [@media(pointer:coarse)]:min-h-11';

/** Los pasos de una orden o una rutina: se cumplen uno por uno. */
export function Pasos({puntos, cambiar, id}: {puntos: string[]; cambiar: (p: string[]) => void; id: string}) {
  const [nuevo, setNuevo] = useState('');
  const agregar = () => { if (nuevo.trim()) { cambiar([...puntos, nuevo.trim()]); setNuevo(''); } };
  return (
    <div>
      <label className="etiqueta" htmlFor={`${id}-paso`}>Pasos, si son varios</label>
      {puntos.length > 0 && <ol className="mb-2 grid gap-1">{puntos.map((p, i) => <li key={`${p}${i}`} className="flex min-h-9 items-center gap-2 text-sm"><span className="w-5 text-tinta-3">{i + 1}</span><span className="min-w-0 flex-1">{p}</span><button type="button" className="boton boton-icono" aria-label={`Quitar el paso ${p}`} onClick={() => cambiar(puntos.filter((_, j) => j !== i))}><XIcon size={15} aria-hidden /></button></li>)}</ol>}
      <div className="flex gap-2">
        <input id={`${id}-paso`} className="campo min-w-0 flex-1" value={nuevo} maxLength={120} placeholder="Revisar el papel" onChange={(e) => setNuevo(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); agregar(); } }} />
        <button type="button" className="boton boton-2 !min-h-full" onClick={agregar} disabled={!nuevo.trim()} aria-label="Agregar paso"><PlusIcon size={16} weight="bold" aria-hidden /></button>
      </div>
    </div>
  );
}

/** Pedir algo: qué, a quién y para cuándo. Lo demás es opcional. Quien no manda elige el área y Torre busca quién lo hace. */
export function Orden({inicial = {}, resumida = false, areas, gente, zona, ahora, jefe = true, alLograr, alCerrar, id = 'orden'}: {
  inicial?: Inicial; /** Si ya está todo dicho, se confirma con un toque en vez de repasar el formulario. */ resumida?: boolean; areas: AreaElegible[]; gente: Alguien[]; zona: string; ahora: Date; jefe?: boolean; alLograr: (texto: string) => void; alCerrar?: () => void; id?: string;
}) {
  const plazo = inicial.venceEn ?? new Date(ahora.getTime() + 2 * 3_600_000);
  const [titulo, setTitulo] = useState(inicial.titulo ?? '');
  const [detalle, setDetalle] = useState(inicial.detalle ?? '');
  const [areaId, setAreaId] = useState(inicial.areaId ?? '');
  const [usuarioId, setUsuarioId] = useState<string | null>(inicial.usuarioId ?? null);
  const [fecha, setFecha] = useState(fechaLocal(plazo, zona));
  const [hora, setHora] = useState(horaLocal(plazo, zona));
  const [evidencia, setEvidencia] = useState<'confirmacion' | 'foto'>(inicial.evidencia ?? 'confirmacion');
  const [critica, setCritica] = useState(inicial.critica ?? false);
  const [puntos, setPuntos] = useState<string[]>([]);
  const [mas, setMas] = useState(false);
  const [corta, setCorta] = useState(resumida && Boolean(inicial.titulo && inicial.areaId && inicial.venceEn));
  const {ocupado, aviso, correr} = usarAccion(alLograr);

  const clave = areas.find((a) => a.id === areaId)?.clave;
  const suyos = gente.filter((p) => (clave ? p.areas.includes(clave) : true)).sort((a, b) => Number(b.enTurno) - Number(a.enTurno));
  const hoy = fechaLocal(ahora, zona);
  const rapidos: [string, Date][] = ([
    ['En 30 min', new Date(ahora.getTime() + 30 * 60_000)], ['En 2 horas', new Date(ahora.getTime() + 2 * 3_600_000)], ['Hoy, 18:00', aUtc(hoy, '18:00', zona)!], ['Mañana, 09:00', aUtc(sumarDias(hoy, 1), '09:00', zona)!],
  ] as [string, Date][]).filter(([, d]) => d > ahora);
  const elegido = aUtc(fecha, hora, zona);
  const pasada = elegido !== null && elegido <= ahora;
  const enviar = (e: React.FormEvent) => {
    e.preventDefault();
    correr(() => accionEncargar({titulo, detalle, areaId, usuarioId, fecha, hora, evidencia, cantidad: null, unidad: '', puntos, critica, origen: inicial.origen ?? null}));
  };

  if (corta) {
    const quien = gente.find((p) => p.id === usuarioId);
    const area = areas.find((a) => a.id === areaId);
    return (
      <form onSubmit={enviar}>
        <div className="flex items-start gap-3.5">
          {quien ? <Avatar nombre={quien.nombre} className="size-11 text-sm" /> : <IconoArea clave={area?.clave ?? ''} className="size-11" tamano={22} />}
          <div className="min-w-0 flex-1">
            <p className="text-base leading-snug font-medium">{titulo}</p>
            <p className="mt-0.5 text-[0.8125rem] text-tinta-2">{quien ? `${quien.nombre}, ${area?.nombre}${quien.enTurno ? '' : ', fuera de turno'}` : `${area?.nombre}, quien esté en turno`}. {elegido && `Para ${cuando(elegido, ahora, zona)}`}{evidencia === 'foto' ? ', con foto' : ''}{critica ? ', urgente' : ''}.</p>
          </div>
        </div>
        <Aviso aviso={aviso} />
        <div className="mt-4 flex flex-wrap gap-2">
          <button className="boton boton-grande min-w-32 flex-1" disabled={ocupado || pasada} autoFocus><PaperPlaneTiltIcon size={17} aria-hidden /> {ocupado ? 'Enviando…' : 'Enviar'}</button>
          <button type="button" className="boton boton-2 boton-grande" onClick={() => setCorta(false)}>Cambiar algo</button>
          {alCerrar && <button type="button" className="boton boton-2 boton-grande" onClick={alCerrar}>Cancelar</button>}
        </div>
      </form>
    );
  }

  return (
    <form className="grid gap-4" onSubmit={enviar}>
      <div>
        <label className="etiqueta" htmlFor={`${id}-que`}>Qué hay que hacer</label>
        <input id={`${id}-que`} className="campo" value={titulo} maxLength={120} placeholder="Cambiar el foco de la 204" onChange={(e) => setTitulo(e.target.value)} required />
      </div>
      <div>
        <label className="etiqueta" htmlFor={`${id}-area`}>{jefe ? 'A qué área' : 'A qué área se lo pides'}</label>
        <select id={`${id}-area`} className="campo" value={areaId} onChange={(e) => { setAreaId(e.target.value); const c = areas.find((a) => a.id === e.target.value)?.clave; if (usuarioId && !gente.find((p) => p.id === usuarioId)?.areas.includes(c ?? '')) setUsuarioId(null); }} required>
          <option value="" disabled>Elige un área</option>
          {areas.map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}
        </select>
      </div>
      {jefe && clave && (
        <fieldset>
          <legend className="etiqueta">A quién</legend>
          <div className="flex flex-wrap gap-1.5">
            <button type="button" aria-pressed={!usuarioId} className={PILDORA} onClick={() => setUsuarioId(null)}>Quien esté en turno</button>
            {suyos.map((p) => <button key={p.id} type="button" aria-pressed={usuarioId === p.id} className={`${PILDORA} !pl-1.5`} onClick={() => setUsuarioId(p.id)}><Avatar nombre={p.nombre} className="size-6 text-[0.625rem]" />{p.nombre.split(' ')[0]}{!p.enTurno && <span className="font-normal text-tinta-3">fuera de turno</span>}</button>)}
          </div>
        </fieldset>
      )}
      <fieldset>
        <legend className="etiqueta">Para cuándo</legend>
        <div className="mb-2 flex flex-wrap gap-1.5">{rapidos.map(([t, d]) => <button key={t} type="button" aria-pressed={fechaLocal(d, zona) === fecha && horaLocal(d, zona) === hora} className={PILDORA} onClick={() => { setFecha(fechaLocal(d, zona)); setHora(horaLocal(d, zona)); }}>{t}</button>)}</div>
        <div className="grid grid-cols-2 gap-2"><input type="date" aria-label="Día" className="campo" value={fecha} min={hoy} onChange={(e) => setFecha(e.target.value)} required /><input type="time" aria-label="Hora" className="campo" value={hora} onChange={(e) => setHora(e.target.value)} required /></div>
        {pasada && <p className="mt-1.5 text-[0.8125rem] text-naranja-tinta">Esa hora ya pasó.</p>}
      </fieldset>
      <div className="flex flex-wrap gap-1.5">
        <button type="button" aria-pressed={evidencia === 'foto'} className={PILDORA} onClick={() => setEvidencia(evidencia === 'foto' ? 'confirmacion' : 'foto')}><CameraIcon size={16} aria-hidden /> Pedir foto al terminar</button>
        <button type="button" aria-pressed={critica} className={PILDORA} onClick={() => setCritica(!critica)}>Urgente</button>
        {!mas && <button type="button" className={`${PILDORA} border-transparent text-tinta-2`} onClick={() => setMas(true)}><PlusIcon size={14} weight="bold" aria-hidden /> Detalles y pasos</button>}
      </div>
      {mas && (
        <div className="entra grid gap-4">
          <div><label className="etiqueta" htmlFor={`${id}-det`}>Detalles</label><textarea id={`${id}-det`} className="campo min-h-20 py-2" value={detalle} maxLength={400} onChange={(e) => setDetalle(e.target.value)} /></div>
          {evidencia === 'confirmacion' && <Pasos puntos={puntos} cambiar={setPuntos} id={id} />}
        </div>
      )}
      <Aviso aviso={aviso} />
      <div className="flex gap-2">
        <button className="boton boton-grande flex-1" disabled={ocupado || !titulo.trim() || !areaId || !elegido || pasada}><PaperPlaneTiltIcon size={17} aria-hidden /> {ocupado ? 'Enviando…' : `Enviar${elegido && !pasada ? `, para ${cuando(elegido, ahora, zona)}` : ''}`}</button>
        {alCerrar && <button type="button" className="boton boton-2 boton-grande" onClick={alCerrar}>Cancelar</button>}
      </div>
    </form>
  );
}
