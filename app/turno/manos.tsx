'use client';

import {useState} from 'react';
import {accionCerrar, accionReportar, accionTomar, type Respuesta} from '@/app/acciones.ts';
import {BackspaceIcon, CameraIcon, CheckIcon, LifebuoyIcon} from '@/componentes/iconos.ts';
import {Aviso} from '@/componentes/ui.tsx';
import {usarAccion} from '@/componentes/usar-accion.ts';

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
  tomadaPor: string | null;
  esMia: boolean;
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

/** Lo que la persona toca: contar, tomar una foto, confirmar o pedir ayuda. */
export function Manos({t, alGuardar}: {t: DatosTarea; alGuardar: (texto: string, bien: boolean) => void}) {
  const [cantidad, setCantidad] = useState('');
  const [ayuda, setAyuda] = useState(false);
  const [motivo, setMotivo] = useState('');
  const {ocupado, aviso, correr} = usarAccion();

  const numero = t.evidencia === 'numero';
  const n = Number(cantidad);
  const falta = numero && cantidad ? Math.max(0, t.requerida! - n) : 0;
  /** Ya se avisó este mismo conteo: no hace falta repetirlo. */
  const repetido = t.bloqueo !== null && falta > 0 && n === t.contada;
  const teclear = (k: string) => setCantidad((c) => (k === 'borrar' ? c.slice(0, -1) : String(Number(c + k)).slice(0, 6)));

  function enviar(foto?: File) {
    correr(async (): Promise<Respuesta<{faltante: number}>> => {
      const f = new FormData();
      f.set('id', t.id);
      if (numero) f.set('cantidad', cantidad);
      if (foto) f.set('foto', await achicar(foto), 'evidencia.jpg');
      const r = await accionCerrar(f);
      if (r.ok) alGuardar(r.datos?.faltante ? `Gerencia ya sabe que faltan ${r.datos.faltante}` : '¡Listo, gracias!', !r.datos?.faltante);
      return r;
    });
  }

  if (ayuda && !t.bloqueo) {
    return (
      <div className="entra flex flex-1 flex-col">
        <h2 className="text-2xl tracking-[-0.03em]">¿Qué pasa?</h2>
        <div className="mt-4 grid gap-2.5">
          {MOTIVOS.map((m) => <button key={m} aria-pressed={motivo === m} className="min-h-14 rounded-[20px] bg-suave px-5 text-left text-[1.0625rem] font-semibold transition-colors duration-300 aria-pressed:bg-azul aria-pressed:text-white" onClick={() => setMotivo(m)}>{m}</button>)}
          <label className="sr-only" htmlFor={`m-${t.id}`}>Cuéntanos más</label>
          <input id={`m-${t.id}`} className="campo min-h-14 !rounded-[20px] px-5" placeholder="O escríbelo con tus palabras" value={motivo} maxLength={300} onChange={(e) => setMotivo(e.target.value)} />
        </div>
        <div className="mt-auto grid gap-2.5 pt-6">
          <Aviso aviso={aviso} />
          <button className="boton boton-grande" disabled={ocupado || !motivo.trim()} onClick={() => correr(() => accionReportar(t.id, motivo), () => alGuardar('Gerencia ya lo sabe y te responderá', false))}>{ocupado ? 'Avisando…' : 'Avisar a Gerencia'}</button>
          <button className="min-h-12 font-semibold text-tinta-2" onClick={() => setAyuda(false)}>Volver</button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col">
      <div className="grid gap-3 empty:hidden">
        {t.cambio && <p className="rounded-[20px] bg-amarillo-suave px-5 py-3.5 text-amarillo-tinta"><b className="block">Cambió el evento. Revísalo otra vez</b>{t.cambio}</p>}
        {t.nota && !t.bloqueo && <p className="rounded-[20px] bg-verde-suave px-5 py-3.5 text-verde-tinta"><b className="block">Gerencia respondió</b>{t.nota}</p>}
        {t.bloqueo && <p className="rounded-[20px] bg-amarillo-suave px-5 py-3.5 text-amarillo-tinta"><b className="block">{t.bloqueo}</b>Gerencia ya lo sabe. Si se arregla, {numero ? 'cuenta otra vez' : 'márcala lista'}.</p>}
        {!numero && t.detalle && <p className="text-lg leading-snug">{t.detalle}</p>}
        {!numero && t.margenCorto && !t.vencida && !t.bloqueo && !t.cambio && <p className="text-tinta-2">Se confirmó hace poco, por eso el tiempo es corto.</p>}
      </div>

      {numero && (
        <div className="flex flex-1 flex-col justify-end">
          <div className="pb-3 text-center">
            <output className={`block text-[4.25rem] leading-none font-semibold tracking-[-0.04em] [font-stretch:80%] ${cantidad ? '' : 'text-[#a9b5d0]'}`} aria-label="Cantidad contada">{cantidad || (t.contada ?? 0)}</output>
            <p className={`mt-1 font-medium ${falta ? 'text-naranja-tinta' : cantidad ? 'text-verde-tinta' : 'text-tinta-2'}`} aria-live="polite">{!cantidad ? `Se necesitan ${t.requerida} ${t.unidad}` : falta ? `Faltan ${falta} para los ${t.requerida}` : `Alcanza para los ${t.requerida}`}</p>
          </div>
          <div className="grid grid-cols-3 gap-2" role="group" aria-label="Teclado">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'todo', '0', 'borrar'].map((k) => (
              <button key={k} type="button" aria-label={k === 'borrar' ? 'Borrar' : k === 'todo' ? `Hay los ${t.requerida}` : k} onClick={() => (k === 'todo' ? setCantidad(String(t.requerida)) : teclear(k))}
                className={`flex h-[clamp(2.75rem,6.3dvh,3.5rem)] items-center justify-center rounded-[18px] text-2xl font-semibold transition-[transform,background-color] duration-150 select-none active:scale-95 ${k === 'todo' ? 'bg-azul-suave !text-base text-azul-2 active:bg-azul-linea' : 'bg-suave active:bg-azul-linea'}`}>
                {k === 'borrar' ? <BackspaceIcon size={26} aria-hidden /> : k === 'todo' ? `Hay ${t.requerida}` : k}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="mt-auto grid gap-2.5 pt-3">
        <Aviso aviso={aviso} />
        {t.tomadaPor && !t.bloqueo && !t.esMia && <p className="text-center text-sm text-tinta-2">{t.tomadaPor} está en eso.</p>}
        {t.evidencia === 'foto' ? (
          <label className={`flex min-h-44 cursor-pointer flex-col items-center justify-center gap-3 rounded-[28px] border-2 border-dashed border-azul-linea bg-azul-suave text-lg font-semibold text-azul-2 transition-transform duration-300 ease-salida focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-foco active:scale-[0.98] ${ocupado ? 'pointer-events-none opacity-60' : ''}`}>
            <span className="boton size-16 px-0" aria-hidden><CameraIcon size={30} weight="fill" /></span>
            {ocupado ? 'Enviando foto…' : 'Tomar foto y terminar'}
            <input type="file" accept="image/*" capture="environment" className="sr-only" disabled={ocupado} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) enviar(f); }} />
          </label>
        ) : (
          <button className={`boton boton-grande ${numero ? '' : 'min-h-24 !rounded-[28px] text-2xl'}`} disabled={ocupado || repetido || (numero && !cantidad)} onClick={() => enviar()}>
            {falta && !repetido ? <LifebuoyIcon size={22} weight="fill" aria-hidden /> : <CheckIcon size={numero ? 22 : 30} weight="bold" aria-hidden />}
            {ocupado ? 'Guardando…' : repetido ? 'Ya avisaste' : falta ? `Avisar que faltan ${falta}` : 'Listo'}
          </button>
        )}
        {!t.bloqueo && (
          <div className="flex gap-2.5">
            <button className="boton boton-2 flex-1 px-2" onClick={() => setAyuda(true)}>Necesito ayuda</button>
            {!t.tomadaPor && <button className="boton boton-2 flex-1 px-2" disabled={ocupado} onClick={() => correr(() => accionTomar(t.id))}>Estoy en eso</button>}
          </div>
        )}
      </div>
    </div>
  );
}
