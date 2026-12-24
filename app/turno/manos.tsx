'use client';

import {useState} from 'react';
import {accionCerrar, accionReportar, accionResponder, accionTomar, type Respuesta} from '@/app/acciones.ts';
import {BackspaceIcon, CameraIcon, CheckIcon, HandPalmIcon, LifebuoyIcon} from '@/componentes/iconos.ts';
import {Aviso} from '@/componentes/ui.tsx';
import {usarAccion} from '@/componentes/usar-accion.ts';
import {guiaConteo, guiaPuntos} from '@/lib/guia.ts';

export interface DatosTarea {
  id: string;
  titulo: string;
  detalle: string | null;
  evento: string;
  empieza: string;
  plazo: string;
  venceEn: Date;
  areaClave: string;
  vencida: boolean;
  margenCorto: boolean;
  evidencia: 'confirmacion' | 'numero' | 'foto';
  requerida: number | null;
  unidad: string | null;
  contada: number | null;
  bloqueo: string | null;
  nota: string | null;
  cambio: string | null;
  /** Mismo evento y misma área: se pueden tomar juntas. */
  grupo: string;
  area: string;
  /** Lo que hay que confirmar uno por uno. */
  puntos: string[];
  /** Lo que dejó dicho quien salió de turno. */
  relevo: string | null;
  /** Gerencia miró la prueba y pidió corregir algo. */
  devuelta: boolean;
  tomadaPor: string | null;
  /** Ya dije «yo me encargo». */
  esMia: boolean;
  deOtro: boolean;
  /** Quién me la encargó, si todavía no confirmo. */
  encargo: string | null;
  /** Me preguntaron cómo voy y no he contestado. */
  pregunta: boolean;
  /** Qué pasa con la ayuda que pedí. */
  ayuda: string | null;
}

const MOTIVOS = ['Falta material', 'Algo está dañado', 'No alcanzo a tiempo'];

/** Achica la foto en el teléfono: sube rápido aunque haya poca señal. */
async function achicar(f: File): Promise<Blob> {
  try {
    const img = await createImageBitmap(f);
    const escala = Math.min(1, 1600 / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * escala);
    c.height = Math.round(img.height * escala);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    return await new Promise((ok) => c.toBlob((b) => ok(b ?? f), 'image/jpeg', 0.8));
  } catch {
    return f;
  }
}

/** Lo que la persona toca. Primero dice que se encarga; después cuenta, toma la foto, confirma cada punto o pide ayuda. */
export function Manos({t, juntas, alGuardar, alAvanzar}: {t: DatosTarea; juntas: string[]; alGuardar: (texto: string, bien: boolean) => void; /** Torre comenta lo que la persona va haciendo. Nulo: vuelve a lo suyo. */ alAvanzar: (texto: string | null) => void}) {
  const [cantidad, setCantidad] = useState('');
  const [ayuda, setAyuda] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [listos, setListos] = useState<string[]>([]);
  /** Con la tarea en mano se muestra con qué cerrarla. Si no es suya, antes se decide quién la lleva. */
  const [hacer, setHacer] = useState(t.esMia || t.bloqueo !== null);
  // Lo que sale bien lo dice Torre arriba; aquí abajo solo aparece lo que falló.
  const {ocupado, aviso, correr} = usarAccion(() => {});

  const numero = t.evidencia === 'numero';
  const n = Number(cantidad);
  const falta = numero && cantidad ? Math.max(0, t.requerida! - n) : 0;
  /** Ya se avisó este mismo conteo: no hace falta repetirlo. */
  const repetido = t.bloqueo !== null && falta > 0 && n === t.contada;
  const contar = (c: string) => { setCantidad(c); alAvanzar(c ? guiaConteo(Number(c), t.requerida!) : null); };
  const teclear = (k: string) => contar(k === 'borrar' ? cantidad.slice(0, -1) : String(Number(cantidad + k)).slice(0, 6));
  const marcar = (p: string, si: boolean) => { const l = si ? [...listos, p] : listos.filter((x) => x !== p); setListos(l); alAvanzar(l.length ? guiaPuntos(l.length, t.puntos.length) : null); };

  function enviar(foto?: File) {
    correr(async (): Promise<Respuesta<{faltante: number}>> => {
      const f = new FormData();
      f.set('id', t.id);
      if (numero) f.set('cantidad', cantidad);
      for (const p of listos) f.append('punto', p);
      if (foto) f.set('foto', await achicar(foto), 'evidencia.jpg');
      const r = await accionCerrar(f);
      if (r.ok) alGuardar(r.datos?.faltante ? `Gerencia ya sabe que faltan ${r.datos.faltante}` : 'Tarea registrada', !r.datos?.faltante);
      return r;
    });
  }

  if (ayuda && !t.bloqueo) {
    return (
      <div className="entra flex flex-1 flex-col">
        <h2 className="text-base">¿Qué pasa?</h2>
        <div className="mt-3 grid gap-2">
          {MOTIVOS.map((m) => <button key={m} aria-pressed={motivo === m} className="min-h-13 rounded-2xl border border-linea-2 bg-papel px-4 text-left text-[0.9375rem] font-medium transition-colors duration-100 aria-pressed:border-marca aria-pressed:bg-marca-suave aria-pressed:text-marca-2" onClick={() => setMotivo(m)}>{m}</button>)}
          <label className="sr-only" htmlFor={`m-${t.id}`}>Cuéntanos más</label>
          <input id={`m-${t.id}`} className="campo min-h-12 px-4" placeholder="O escríbelo con tus palabras" value={motivo} maxLength={300} onChange={(e) => setMotivo(e.target.value)} />
        </div>
        <div className="mt-auto grid gap-2.5 pt-6">
          <Aviso aviso={aviso} />
          <button className="boton boton-grande" disabled={ocupado || !motivo.trim()} onClick={() => correr(() => accionReportar(t.id, motivo), () => alGuardar('Gerencia ya lo sabe y te responderá', false))}>{ocupado ? 'Avisando…' : 'Avisar a Gerencia'}</button>
          <button className="min-h-11 font-medium text-tinta-2" onClick={() => setAyuda(false)}>Volver</button>
        </div>
      </div>
    );
  }

  const mensajes = (
    <div className="grid gap-3 empty:hidden">
      {t.cambio && <p className="rounded-2xl bg-amarillo-suave px-3.5 py-2.5 text-amarillo-tinta"><b className="block">Cambió el evento. Revísalo otra vez</b>{t.cambio}</p>}
      {t.devuelta && <p className="rounded-2xl bg-amarillo-suave px-3.5 py-2.5 text-amarillo-tinta"><b className="block">{t.encargo ?? 'Gerencia'} miró la foto y falta un detalle</b>{t.nota}</p>}
      {t.nota && !t.bloqueo && !t.devuelta && <p className="rounded-2xl bg-verde-suave px-3.5 py-2.5 text-verde-tinta"><b className="block">Gerencia respondió</b>{t.nota}</p>}
      {t.relevo && !t.bloqueo && <p className="rounded-2xl bg-marca-suave px-3.5 py-2.5 text-marca-2"><b className="block">Del turno anterior</b>{t.relevo}</p>}
      {t.bloqueo && <p className="rounded-2xl bg-amarillo-suave px-3.5 py-2.5 text-amarillo-tinta"><b className="block">{t.bloqueo}</b>{t.ayuda}. Si se arregla, {numero ? 'cuenta otra vez' : 'márcala lista'}.</p>}
    </div>
  );
  const detalle = t.detalle && <p className="hoja px-4 py-3.5 text-base leading-snug">{t.detalle}</p>;

  if (!hacer) {
    return (
      <div className="flex flex-1 flex-col">
        <div className="grid gap-3">
          {t.encargo && !t.devuelta && <p className="rounded-2xl bg-marca-suave px-3.5 py-2.5 text-marca-2"><b>{t.encargo} te la encargó.</b> Confirma para que sepa que cuenta contigo.</p>}
          {t.deOtro && <p className="hoja px-4 py-3.5 text-base">{t.tomadaPor} se encarga de esta.</p>}
          {mensajes}
          {detalle}
          {numero && !t.detalle && <p className="hoja px-4 py-3.5 text-base">Se necesitan <b>{t.requerida} {t.unidad}</b></p>}
          {t.puntos.length > 0 && <ul className="hoja grid gap-2 px-4 py-3.5">{t.puntos.map((p) => <li key={p} className="flex items-center gap-2.5"><span className="size-1.5 shrink-0 rounded-full bg-marca" aria-hidden />{p}</li>)}</ul>}
          {t.margenCorto && !t.vencida && !t.cambio && <p className="px-1 text-tinta-2">Se confirmó hace poco, por eso el tiempo es corto.</p>}
        </div>
        <div className="mt-auto grid gap-2.5 pt-4">
          <Aviso aviso={aviso} />
          {!t.deOtro && <button className="boton boton-grande" disabled={ocupado} onClick={() => correr(() => accionTomar([t.id]))}><HandPalmIcon size={19} aria-hidden /> {ocupado ? 'Guardando…' : 'Yo me encargo'}</button>}
          {juntas.length > 1 && <button className="boton boton-2 boton-grande" disabled={ocupado} onClick={() => correr(() => accionTomar(juntas))}>Me encargo de las {juntas.length} de {t.area}</button>}
          <div className="flex gap-2.5">
            {!t.deOtro && <button className="boton boton-2 flex-1 px-2" onClick={() => setAyuda(true)}>No puedo</button>}
            <button className="boton boton-2 flex-1 px-2" onClick={() => setHacer(true)}>Ya está hecha</button>
          </div>
        </div>
      </div>
    );
  }

  const faltanPuntos = t.puntos.length - listos.length;
  return (
    <div className="flex flex-1 flex-col">
      <div className="grid gap-3 empty:hidden">
        {t.pregunta && !t.bloqueo && (
          <div className="grid grid-cols-2 gap-2.5" role="group" aria-label="¿Cómo vas?">
            <button className="boton min-h-12" disabled={ocupado} onClick={() => correr(() => accionResponder(t.id), () => alAvanzar('Gracias. Sigamos, aquí estoy.'))}>Voy bien</button>
            <button className="boton boton-2 min-h-12" onClick={() => setAyuda(true)}>Necesito ayuda</button>
          </div>
        )}
        {mensajes}
        {!numero && detalle}
        {t.puntos.length > 0 && (
          <fieldset className="hoja px-4 py-1.5">
            <legend className="sr-only">Confirma cada punto</legend>
            {t.puntos.map((p) => (
              <label key={p} className="flex min-h-12 cursor-pointer items-center gap-3 border-b border-linea text-base last:border-0">
                <input type="checkbox" className="size-6 shrink-0 accent-marca" checked={listos.includes(p)} onChange={(e) => marcar(p, e.target.checked)} />{p}
              </label>
            ))}
          </fieldset>
        )}
      </div>

      {numero && (
        <div className="flex flex-1 flex-col justify-end">
          <div className="pb-3 text-center">
            <output className={`block text-[3.5rem] leading-none font-medium tracking-[-0.04em] ${cantidad ? '' : 'text-apagado'}`} aria-label="Cantidad contada">{cantidad || (t.contada ?? 0)}</output>
            <p className={`mt-1 font-medium ${falta ? 'text-naranja-tinta' : cantidad ? 'text-verde-tinta' : 'text-tinta-2'}`} aria-live="polite">{!cantidad ? `Se necesitan ${t.requerida} ${t.unidad}` : falta ? `Faltan ${falta} para los ${t.requerida}` : `Alcanza para los ${t.requerida}`}</p>
          </div>
          <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Teclado">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'todo', '0', 'borrar'].map((k) => (
              <button key={k} type="button" aria-label={k === 'borrar' ? 'Borrar' : k === 'todo' ? `Hay los ${t.requerida}` : k} onClick={() => (k === 'todo' ? contar(String(t.requerida)) : teclear(k))}
                className={`flex h-[clamp(2.75rem,6.3dvh,3.5rem)] items-center justify-center rounded-2xl bg-papel text-xl font-medium shadow-hoja select-none active:bg-[#e2eae4] ${k === 'todo' ? '!text-sm text-marca-2' : ''}`}>
                {k === 'borrar' ? <BackspaceIcon size={22} aria-hidden /> : k === 'todo' ? `Hay ${t.requerida}` : k}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="mt-auto grid gap-2.5 pt-3">
        <Aviso aviso={aviso} />
        {t.evidencia === 'foto' ? (
          <label className={`flex min-h-28 cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-apagado bg-suave font-medium focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-foco ${ocupado ? 'pointer-events-none opacity-60' : ''}`}>
            <CameraIcon size={26} className="text-tinta-2" aria-hidden />
            {ocupado ? 'Enviando foto…' : 'Tomar foto y terminar'}
            <input type="file" accept="image/*" capture="environment" className="sr-only" disabled={ocupado} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) enviar(f); }} />
          </label>
        ) : (
          <button className={`boton boton-grande`} disabled={ocupado || repetido || (numero && !cantidad) || faltanPuntos > 0} onClick={() => enviar()}>
            {falta && !repetido ? <LifebuoyIcon size={18} aria-hidden /> : <CheckIcon size={17} weight="bold" aria-hidden />}
            {ocupado ? 'Guardando…' : repetido ? 'Ya avisaste' : falta ? `Avisar que faltan ${falta}` : faltanPuntos > 0 ? `Confirma ${faltanPuntos === 1 ? '1 punto más' : `${faltanPuntos} puntos`}` : 'Marcar como lista'}
          </button>
        )}
        {!t.bloqueo && !(t.pregunta && t.esMia) && (
          <div className="flex gap-2.5">
            <button className="boton boton-2 flex-1 px-2" onClick={() => setAyuda(true)}>Necesito ayuda</button>
            {!t.esMia && <button className="boton boton-2 flex-1 px-2" onClick={() => setHacer(false)}>Volver</button>}
          </div>
        )}
      </div>
    </div>
  );
}
