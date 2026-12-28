'use client';

import {useState} from 'react';
import {accionEntender, accionPedir} from '@/app/acciones.ts';
import {IconoArea} from '@/componentes/area.tsx';
import {PaperPlaneTiltIcon} from '@/componentes/iconos.ts';
import type {AreaElegible} from '@/componentes/orden.tsx';
import {Aviso} from '@/componentes/ui.tsx';
import {usarAccion} from '@/componentes/usar-accion.ts';
import {aUtc, cuando, fechaLocal, horaLocal, sumarDias} from '@/lib/fechas.ts';
import {Hoja, Respuesta} from './hoja.tsx';

const PRONTO: [number, string][] = [[15, 'Lo antes posible'], [30, 'En media hora'], [60, 'En una hora']];
export interface DeSiempre {titulo: string; areaId: string}

/** Pedirle algo a otra área, una pregunta por pantalla: qué, a quién (solo si no se entiende) y para cuándo. Torre escoge a la persona. */
export function Pedir({areas, siempre, zona, alCerrar, alLograr}: {areas: AreaElegible[]; /** Lo que esta persona más pide. */ siempre: DeSiempre[]; zona: string; alCerrar: () => void; alLograr: (a: string | null) => void}) {
  const [paso, setPaso] = useState<'que' | 'quien' | 'cuando' | 'hora'>('que');
  const [texto, setTexto] = useState('');
  const [que, setQue] = useState<{titulo: string; areaId: string | null; venceEn: Date | null}>({titulo: '', areaId: null, venceEn: null});
  const [hora, setHora] = useState('');
  const {ocupado, aviso, correr, setAviso} = usarAccion();
  const area = areas.find((a) => a.id === que.areaId);
  const ahora = new Date();
  const ir = (p: typeof paso) => () => { setAviso(null); setPaso(p); };
  const sigue = (q: typeof que) => { setQue(q); setPaso(areas.some((a) => a.id === q.areaId) ? 'cuando' : 'quien'); };
  const enviar = (para: {enMin: number} | {venceEn: Date}) => correr(() => accionPedir(que.titulo, que.areaId!, para), (d) => alLograr(d?.a ?? null));

  if (paso === 'que') {
    return (
      <Hoja titulo="¿Qué necesitas?" alCerrar={alCerrar}>
        <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); if (texto.trim()) correr(() => accionEntender(texto), (d) => d && sigue(d)); }}>
          <label className="sr-only" htmlFor="pedido">Lo que necesitas</label>
          <input id="pedido" className="campo min-h-13 !text-base" value={texto} maxLength={200} placeholder="Una cuna para la 704" autoComplete="off" autoFocus enterKeyHint="next" onChange={(e) => setTexto(e.target.value)} />
          <button className="boton boton-marca boton-grande" disabled={ocupado || !texto.trim()}>{ocupado ? 'Un momento…' : 'Seguir'}</button>
        </form>
        <Aviso aviso={aviso} />
        {siempre.length > 0 && !texto && (
          <div className="mt-1.5">
            <p className="mb-2 text-[0.875rem] text-tinta-2">Lo que más pides</p>
            <div className="grid gap-2">{siempre.map((x) => <button key={x.titulo} type="button" className="pildora min-h-12 px-4 text-left !text-[0.9375rem]" onClick={() => sigue({...x, venceEn: null})}>{x.titulo}</button>)}</div>
          </div>
        )}
      </Hoja>
    );
  }
  if (paso === 'quien') {
    return (
      <Hoja titulo="¿A quién se lo pido?" alCerrar={alCerrar} alVolver={ir('que')}>
        {areas.map((a) => <Respuesta key={a.id} texto={a.nombre} icono={<IconoArea clave={a.clave} className="size-9" tamano={18} />} alTocar={() => { setQue({...que, areaId: a.id}); setPaso('cuando'); }} />)}
      </Hoja>
    );
  }
  const resumen = <p className="-mt-2 text-tinta-2">{que.titulo}, a {area?.nombre}. <button type="button" className="enlace py-2" onClick={ir('quien')}>Cambiar área</button></p>;
  if (paso === 'hora') {
    const hoy = fechaLocal(ahora, zona);
    const dicha = hora ? aUtc(hoy, hora, zona) : null;
    const para = dicha && (dicha > ahora ? dicha : aUtc(sumarDias(hoy, 1), hora, zona));
    return (
      <Hoja titulo="¿A qué hora?" alCerrar={alCerrar} alVolver={ir('cuando')}>
        <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); if (para) enviar({venceEn: para}); }}>
          <label className="sr-only" htmlFor="pedido-hora">Hora</label>
          <input id="pedido-hora" type="time" className="campo min-h-13 !text-base" value={hora} onChange={(e) => setHora(e.target.value)} autoFocus required />
          <Aviso aviso={aviso} />
          <button className="boton boton-marca boton-grande" disabled={ocupado || !para}><PaperPlaneTiltIcon size={18} aria-hidden /> {ocupado ? 'Pidiendo…' : para ? `Pedir para ${cuando(para, ahora, zona)}` : 'Pedir'}</button>
        </form>
      </Hoja>
    );
  }
  return (
    <Hoja titulo="¿Para cuándo?" alCerrar={alCerrar} alVolver={ir('que')}>
      {resumen}
      {que.venceEn && que.venceEn > ahora && <Respuesta ocupado={ocupado} texto={`Para ${cuando(que.venceEn, ahora, zona)}`} detalle="Como me dijiste" alTocar={() => enviar({venceEn: que.venceEn!})} />}
      {PRONTO.map(([enMin, t]) => <Respuesta key={enMin} ocupado={ocupado} texto={t} detalle={`A las ${horaLocal(new Date(ahora.getTime() + enMin * 60_000), zona)}`} alTocar={() => enviar({enMin})} />)}
      <Respuesta ocupado={ocupado} texto="A otra hora" alTocar={ir('hora')} />
      <Aviso aviso={aviso} />
    </Hoja>
  );
}
