'use client';

import {useState} from 'react';
import {accionCerrar, accionPasar, accionReportar, accionResponder, accionTomar, type Respuesta} from '@/app/acciones.ts';
import {BackspaceIcon, CameraIcon, CheckIcon, HandPalmIcon, LifebuoyIcon} from '@/componentes/iconos.ts';
import {Avatar, Aviso} from '@/componentes/ui.tsx';
import {usarAccion} from '@/componentes/usar-accion.ts';
import {achicar} from '@/lib/achicar.ts';
import {horaLocal} from '@/lib/fechas.ts';
import {guiaConteo, guiaPuntos, ratos, type TareaGuiada} from '@/lib/guia.ts';
import type {Medida} from '@/lib/puntos.ts';
import {Hoja, Respuesta as Opcion} from './hoja.tsx';

export interface DatosTarea extends TareaGuiada {
  id: string;
  titulo: string;
  detalle: string | null;
  evento: string;
  /** El evento completo en una hoja, si la tarea es de uno. */
  orden: string | null;
  empieza: string;
  plazo: string;
  areaClave: string;
  margenCorto: boolean;
  requerida: number | null;
  unidad: string | null;
  contada: number | null;
  nota: string | null;
  /** Mismo evento y misma área: se pueden tomar juntas. */
  grupo: string;
  area: string;
  /** Lo que dejó dicho quien salió de turno. */
  relevo: string | null;
  /** Me la preguntaron a mí y espera mi respuesta. */
  esperaMi: boolean;
  /** Qué pasa con la ayuda que pedí. */
  ayuda: string | null;
  /** Quienes están en turno y podrían ir en mi lugar. */
  pueden: {id: string; nombre: string}[];
}

/** Cuántas personas se ofrecen con su nombre al decir «no puedo». Las demás las busca Torre. */
const POR_NOMBRE = 3;

/** Lo que la persona toca. Primero dice si va; después cuenta, toma la foto, confirma cada punto o dice que no puede. */
export function Manos({t, juntas, zona, alGuardar, alAvanzar}: {t: DatosTarea; juntas: string[]; zona: string; /** Torre lo dice en grande y sigue con lo que viene. */ alGuardar: (texto: string, bien: boolean, sigue?: string) => void; /** Torre comenta lo que la persona va haciendo. Nulo: vuelve a lo suyo. */ alAvanzar: (texto: string | null, medida?: Medida | null) => void}) {
  const [cantidad, setCantidad] = useState('');
  const [pregunta, setPregunta] = useState<'rato' | 'no' | 'falta' | null>(null);
  const [motivo, setMotivo] = useState('');
  const [listos, setListos] = useState<string[]>([]);
  /** Con la tarea en mano se muestra con qué cerrarla. Si no es suya, antes se decide quién va. */
  const [hacer, setHacer] = useState((t.esMia && !t.preguntando) || (t.bloqueo !== null && !t.sinQuien));
  // Lo que sale bien lo dice Torre arriba; aquí abajo solo aparece lo que falló.
  const {ocupado, aviso, correr} = usarAccion(() => {});

  const numero = t.evidencia === 'numero';
  const n = Number(cantidad);
  const faltan = numero && cantidad ? Math.max(0, t.requerida! - n) : 0;
  /** Ya se avisó este mismo conteo: no hace falta repetirlo. */
  const repetido = t.bloqueo !== null && faltan > 0 && n === t.contada;
  const contar = (c: string) => { setCantidad(c); alAvanzar(c ? guiaConteo(Number(c), t.requerida!) : null, c ? {n: Math.min(1, Number(c) / t.requerida!), poco: Number(c) < t.requerida!} : null); };
  const teclear = (k: string) => contar(k === 'borrar' ? cantidad.slice(0, -1) : String(Number(cantidad + k)).slice(0, 6));
  const marcar = (p: string, si: boolean) => { const l = si ? [...listos, p] : listos.filter((x) => x !== p); setListos(l); alAvanzar(l.length ? guiaPuntos(l.length, t.puntos.length) : null, l.length ? {n: l.length / t.puntos.length, poco: false} : null); };

  function enviar(foto?: File) {
    correr(async (): Promise<Respuesta<{faltante: number}>> => {
      const f = new FormData();
      f.set('id', t.id);
      if (numero) f.set('cantidad', cantidad);
      for (const p of listos) f.append('punto', p);
      if (foto) f.set('foto', await achicar(foto), 'evidencia.jpg');
      const r = await accionCerrar(f);
      if (r.ok) alGuardar(r.datos?.faltante ? `Gerencia ya sabe que faltan ${r.datos.faltante}` : '', !r.datos?.faltante);
      return r;
    });
  }

  const cerrar = () => { setPregunta(null); setMotivo(''); };
  const voy = (enMin: number | null = null, ids = [t.id]) => correr(() => accionTomar(ids, enMin), cerrar);
  const paso = (a: string | null) => correr(() => accionPasar(t.id, a), (r) => {
    const quien = r?.pregunta?.split(' ')[0];
    if (!quien) alGuardar('No hay problema', false, 'Gerencia decide quién va.');
    else if (r!.sigue) alGuardar(`Le pregunté a ${quien}`, false, 'Hasta que diga que sí, sigue contigo.');
    else alGuardar('No hay problema', false, `Ya le pregunté a ${quien}.`);
  });
  const falta = (que: string) => correr(() => accionReportar(t.id, que), () => alGuardar('Gracias por avisar', false, 'Gerencia lo resuelve y te responde.'));
  const ahora = new Date();
  const sube = (
    <>
      {pregunta === 'rato' && (
        <Hoja titulo="¿En cuánto puedes?" alCerrar={cerrar}>
          {ratos(t.venceEn, ahora).map((n) => <Opcion key={n} ocupado={ocupado} texto={`En ${n} minutos`} detalle={`A las ${horaLocal(new Date(ahora.getTime() + n * 60_000), zona)}${t.pide ? `. Se lo digo a ${t.pide}` : ''}`} alTocar={() => voy(n)} />)}
          <Aviso aviso={aviso} />
        </Hoja>
      )}
      {pregunta === 'no' && (
        <Hoja titulo="No pasa nada. ¿Qué hacemos?" alCerrar={cerrar}>
          <Opcion ocupado={ocupado} texto={t.pueden.length ? 'Busca a alguien más' : 'Que Gerencia decida quién va'} detalle={t.pueden.length ? 'Yo me encargo de preguntar' : `Ahora no hay nadie más en ${t.area}`} alTocar={() => paso(null)} />
          {t.pueden.slice(0, POR_NOMBRE).map((p) => <Opcion key={p.id} ocupado={ocupado} texto={`Que vaya ${p.nombre.split(' ')[0]}`} detalle="Le pregunto y te digo si puede" icono={<Avatar nombre={p.nombre} className="size-9 text-xs" />} alTocar={() => paso(p.id)} />)}
          <Opcion ocupado={ocupado} texto="No hay o está dañado" detalle="Le aviso a Gerencia" alTocar={() => setPregunta('falta')} />
          <Aviso aviso={aviso} />
        </Hoja>
      )}
      {pregunta === 'falta' && (
        <Hoja titulo="¿Qué pasa?" alCerrar={cerrar} alVolver={() => setPregunta('no')}>
          <Opcion ocupado={ocupado} texto="No hay" alTocar={() => falta('No hay')} />
          <Opcion ocupado={ocupado} texto="Está dañado" alTocar={() => falta('Está dañado')} />
          <form className="mt-1 grid gap-2.5" onSubmit={(e) => { e.preventDefault(); if (motivo.trim()) falta(motivo); }}>
            <label className="sr-only" htmlFor={`m-${t.id}`}>Cuéntalo con tus palabras</label>
            <input id={`m-${t.id}`} className="campo min-h-13" placeholder="O cuéntalo con tus palabras" value={motivo} maxLength={300} onChange={(e) => setMotivo(e.target.value)} />
            {motivo.trim() && <button className="boton boton-marca boton-grande" disabled={ocupado}>{ocupado ? 'Avisando…' : 'Avisar a Gerencia'}</button>}
          </form>
          <Aviso aviso={aviso} />
        </Hoja>
      )}
    </>
  );

  const mensajes = (
    <div className="grid gap-3 empty:hidden">
      {t.cambio && <p className="rounded-lg bg-amarillo-suave px-3.5 py-2.5 text-amarillo-tinta"><b className="block">Cambió el evento. Revísalo otra vez</b>{t.cambio}</p>}
      {t.devuelta && <p className="rounded-lg bg-amarillo-suave px-3.5 py-2.5 text-amarillo-tinta"><b className="block">{t.encargo ?? 'Gerencia'} miró la foto y falta un detalle</b>{t.nota}</p>}
      {t.nota && !t.bloqueo && !t.devuelta && <p className="rounded-lg bg-verde-suave px-3.5 py-2.5 text-verde-tinta"><b className="block">Gerencia respondió</b>{t.nota}</p>}
      {t.relevo && !t.bloqueo && <p className="rounded-lg bg-gris/70 px-3.5 py-2.5"><b className="block">Del turno anterior</b>{t.relevo}</p>}
      {t.bloqueo && !t.sinQuien && <p className="rounded-lg bg-amarillo-suave px-3.5 py-2.5 text-amarillo-tinta"><b className="block">{t.bloqueo}</b>{t.ayuda}. Si se arregla, {numero ? 'cuenta otra vez' : 'márcala lista'}.</p>}
    </div>
  );
  const detalle = t.detalle && <p className="hoja px-4 py-3.5 text-base leading-snug">{t.detalle}</p>;

  if (!hacer) {
    return (
      <div className="flex flex-1 flex-col">
        <div className="grid gap-3">
          {mensajes}
          {detalle}
          {numero && !t.detalle && <p className="hoja px-4 py-3.5 text-base">Se necesitan <b>{t.requerida} {t.unidad}</b></p>}
          {t.puntos.length > 0 && <ul className="hoja grid gap-2 px-4 py-3.5">{t.puntos.map((p) => <li key={p} className="flex items-center gap-2.5"><span className="size-1.5 shrink-0 rounded-full bg-tinta" aria-hidden />{p}</li>)}</ul>}
          {t.margenCorto && !t.vencida && !t.cambio && <p className="px-1 text-tinta-2">Se confirmó hace poco, por eso el tiempo es corto.</p>}
        </div>
        <div className="mt-auto grid gap-2.5 pt-4">
          {!pregunta && <Aviso aviso={aviso} />}
          {/* Quien ya dijo que no, o ve que la tiene otra persona, todavía puede decir «voy yo». */}
          {!(t.deOtro && t.confirmada) && <button className={`boton boton-grande ${t.preguntando || t.sinQuien || t.deOtro ? 'boton-2' : 'boton-marca'}`} disabled={ocupado} onClick={() => voy()}><HandPalmIcon size={19} aria-hidden /> {ocupado && !pregunta ? 'Un momento…' : t.preguntando ? 'Al final voy yo' : t.sinQuien || t.deOtro ? 'Voy yo' : 'Yo voy'}</button>}
          {!t.preguntando && !t.sinQuien && !t.deOtro && (
            <>
              {juntas.length > 1 && <button className="boton boton-2 boton-grande" disabled={ocupado} onClick={() => voy(null, juntas)}>Voy por las {juntas.length} de {t.area}</button>}
              <div className="grid grid-cols-2 gap-2.5">
                <button className="boton boton-2 boton-grande px-2" disabled={ocupado} onClick={() => setPregunta('rato')}>En un rato</button>
                <button className="boton boton-2 boton-grande px-2" disabled={ocupado} onClick={() => setPregunta('no')}>No puedo</button>
              </div>
            </>
          )}
          {t.deOtro && t.confirmada && <button className="boton boton-2 boton-grande" onClick={() => setHacer(true)}>Ya la hice yo</button>}
        </div>
        {sube}
      </div>
    );
  }

  const faltanPuntos = t.puntos.length - listos.length;
  return (
    <div className="flex flex-1 flex-col">
      <div className="grid gap-3 empty:hidden">
        {mensajes}
        {!numero && detalle}
        {t.puntos.length > 0 && (
          <fieldset className="hoja px-4 py-1.5">
            <legend className="sr-only">Confirma cada punto</legend>
            {t.puntos.map((p) => (
              <label key={p} className="flex min-h-12 cursor-pointer items-center gap-3 border-b border-linea text-base last:border-0">
                <input type="checkbox" className="size-6 shrink-0" checked={listos.includes(p)} onChange={(e) => marcar(p, e.target.checked)} />{p}
              </label>
            ))}
          </fieldset>
        )}
      </div>

      {numero && (
        <div className="flex flex-1 flex-col justify-end">
          <div className="pb-3 text-center">
            <output className={`block text-[3.5rem] leading-none tracking-[-0.05em] ${cantidad ? '' : 'text-apagado'}`} aria-label="Cantidad contada">{cantidad || (t.contada ?? 0)}</output>
            <p className={`mt-1 font-medium ${faltan ? 'text-naranja-tinta' : cantidad ? 'text-verde-tinta' : 'text-tinta-2'}`} aria-live="polite">{!cantidad ? `Se necesitan ${t.requerida} ${t.unidad}` : faltan ? `Faltan ${faltan} para los ${t.requerida}` : `Alcanza para los ${t.requerida}`}</p>
          </div>
          <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Teclado">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'todo', '0', 'borrar'].map((k) => (
              <button key={k} type="button" aria-label={k === 'borrar' ? 'Borrar' : k === 'todo' ? `Hay los ${t.requerida}` : k} onClick={() => (k === 'todo' ? contar(String(t.requerida)) : teclear(k))}
                className={`flex h-[clamp(2.75rem,6.3dvh,3.5rem)] items-center justify-center rounded-lg border border-linea bg-papel text-xl font-medium select-none active:bg-gris ${k === 'todo' ? '!text-sm' : ''}`}>
                {k === 'borrar' ? <BackspaceIcon size={22} aria-hidden /> : k === 'todo' ? `Hay ${t.requerida}` : k}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="mt-auto grid gap-2.5 pt-3">
        {!pregunta && <Aviso aviso={aviso} />}
        {t.evidencia === 'foto' ? (
          <label className={`flex min-h-28 cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl bg-marca-boton font-semibold text-sobre focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-marca ${ocupado ? 'pointer-events-none opacity-60' : ''}`}>
            <CameraIcon size={26} aria-hidden />
            {ocupado ? 'Enviando foto…' : 'Tomar foto y terminar'}
            <input type="file" accept="image/*" capture="environment" className="sr-only" disabled={ocupado} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) enviar(f); }} />
          </label>
        ) : (
          <button className="boton boton-marca boton-grande" disabled={ocupado || repetido || (numero && !cantidad) || faltanPuntos > 0} onClick={() => enviar()}>
            {faltan && !repetido ? <LifebuoyIcon size={18} aria-hidden /> : <CheckIcon size={17} weight="bold" aria-hidden />}
            {ocupado ? 'Guardando…' : repetido ? 'Ya avisaste' : faltan ? `Avisar que faltan ${faltan}` : faltanPuntos > 0 ? `Confirma ${faltanPuntos === 1 ? '1 punto más' : `${faltanPuntos} puntos`}` : t.pregunta ? 'Sí, ya está' : 'Ya está'}
          </button>
        )}
        {!t.bloqueo && (
          <div className="grid grid-flow-col auto-cols-fr gap-2.5">
            {t.pregunta && t.esMia && <button className="boton boton-2 boton-grande px-2" disabled={ocupado} onClick={() => correr(() => accionResponder(t.id), () => alAvanzar(t.pide ? `Gracias. Se lo digo a ${t.pide}.` : 'Gracias. Sigamos, aquí estoy.'))}>Todavía voy</button>}
            {t.esMia ? <button className="boton boton-2 boton-grande px-2" disabled={ocupado} onClick={() => setPregunta('no')}>{t.pregunta ? 'No pude' : 'No puedo'}</button> : <button className="boton boton-2 boton-grande px-2" onClick={() => setHacer(false)}>Volver</button>}
          </div>
        )}
      </div>
      {sube}
    </div>
  );
}
