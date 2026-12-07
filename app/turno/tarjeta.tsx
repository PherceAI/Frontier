'use client';

import {useState} from 'react';
import {Camera, Check, LifeBuoy, Minus, Plus} from 'lucide-react';
import {accionCerrar, accionReportar, accionTomar, type Respuesta} from '@/app/acciones.ts';
import {Aviso} from '@/componentes/ui.tsx';
import {usarAccion} from '@/componentes/usar-accion.ts';

export interface DatosTarjeta {
  id: string;
  titulo: string;
  detalle: string | null;
  contexto: string;
  plazo: string;
  vencida: boolean;
  margenCorto: boolean;
  evidencia: 'confirmacion' | 'numero' | 'foto';
  requerida: number | null;
  unidad: string | null;
  contada: number | null;
  bloqueo: string | null;
  nota: string | null;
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

export function Tarjeta({t, alGuardar}: {t: DatosTarjeta; alGuardar: (mensaje: string) => void}) {
  const [cantidad, setCantidad] = useState(t.contada === null ? '' : String(t.contada));
  const [ayuda, setAyuda] = useState(false);
  const [motivo, setMotivo] = useState('');
  const {ocupado, aviso, correr} = usarAccion();

  const escrito = cantidad.trim() !== '';
  const falta = t.evidencia === 'numero' && escrito ? Math.max(0, t.requerida! - Number(cantidad)) : 0;
  /** Ya se avisó este mismo conteo: no hace falta repetirlo. */
  const repetido = t.bloqueo !== null && falta > 0 && Number(cantidad) === t.contada;
  const mover = (n: number) => setCantidad(String(Math.max(0, (escrito ? Number(cantidad) : t.requerida!) + n)));

  function enviar(foto?: File) {
    correr(async (): Promise<Respuesta<{faltante: number}>> => {
      const f = new FormData();
      f.set('id', t.id);
      if (t.evidencia === 'numero') f.set('cantidad', cantidad);
      if (foto) f.set('foto', await achicar(foto), 'evidencia.jpg');
      const r = await accionCerrar(f);
      if (r.ok) alGuardar(r.datos?.faltante ? r.mensaje! : `«${t.titulo}» quedó lista. ¡Gracias!`);
      return r;
    });
  }

  return (
    <li className="hoja p-4">
      <h3 className="text-lg">{t.titulo}</h3>
      <p className="mt-0.5 text-tinta-2">{t.contexto}</p>
      {t.detalle && <p className="mt-2">{t.detalle}</p>}
      <p className={`mt-2 inline-block rounded px-2 py-0.5 text-sm font-bold ${t.vencida ? 'bg-naranja-suave text-naranja-tinta' : 'bg-[#eef2f6]'}`}>
        {t.vencida ? 'Se pasó la hora. ¿Algo te frena?' : `Hasta ${t.plazo}`}
      </p>
      {t.margenCorto && !t.vencida && <p className="mt-2 text-sm text-tinta-2">Este evento se confirmó hace poco, por eso el tiempo es corto.</p>}
      {t.nota && !t.bloqueo && <p className="mt-3 rounded-md bg-verde-suave px-3 py-2 text-sm"><b>Gerencia:</b> {t.nota}</p>}
      {t.bloqueo && (
        <p className="mt-3 rounded-md bg-amarillo-suave px-3 py-2 text-sm text-amarillo-tinta">
          <b>{t.bloqueo}.</b> Gerencia ya lo sabe. Si se arregla, {t.evidencia === 'numero' ? 'cuenta otra vez' : 'márcala lista'}.
        </p>
      )}
      {t.tomadaPor && !t.bloqueo && <p className="mt-3 text-sm text-tinta-2">{t.esMia ? 'Estás en eso.' : `${t.tomadaPor} está en eso.`}</p>}

      {t.evidencia === 'numero' && (
        <div className="mt-4">
          <label className="etiqueta" htmlFor={`n-${t.id}`}>¿Cuántos hay? Se necesitan {t.requerida}</label>
          <div className="flex gap-2">
            <button type="button" className="boton boton-2 w-14 px-0" aria-label="Uno menos" onClick={() => mover(-1)}><Minus size={20} /></button>
            <input id={`n-${t.id}`} className="campo min-h-13 min-w-0 flex-1 text-center !text-2xl font-bold" inputMode="numeric" placeholder="0" value={cantidad}
              onChange={(e) => setCantidad(e.target.value.replace(/\D/g, '').slice(0, 6))} />
            <button type="button" className="boton boton-2 w-14 px-0" aria-label="Uno más" onClick={() => mover(1)}><Plus size={20} /></button>
          </div>
        </div>
      )}

      <div className="mt-4 grid gap-2">
        {t.evidencia === 'foto' ? (
          <label className={`boton min-h-13 text-base focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-foco ${ocupado ? 'pointer-events-none opacity-55' : ''}`}>
            <Camera size={20} aria-hidden /> {ocupado ? 'Enviando foto…' : 'Tomar foto y terminar'}
            <input type="file" accept="image/*" capture="environment" className="sr-only" disabled={ocupado}
              onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) enviar(f); }} />
          </label>
        ) : (
          <button className="boton min-h-13 text-base" disabled={ocupado || repetido || (t.evidencia === 'numero' && !escrito)} onClick={() => enviar()}>
            {falta && !repetido ? <LifeBuoy size={20} aria-hidden /> : <Check size={20} strokeWidth={2.5} aria-hidden />}
            {ocupado ? 'Guardando…' : repetido ? 'Ya avisaste' : falta ? `Avisar que faltan ${falta}` : 'Listo'}
          </button>
        )}
        {!t.bloqueo && (
          <button className="boton boton-2 min-h-13 text-base" aria-expanded={ayuda} onClick={() => setAyuda(!ayuda)}>
            <LifeBuoy size={20} aria-hidden /> Necesito ayuda
          </button>
        )}
      </div>

      {ayuda && !t.bloqueo && (
        <div className="mt-3 border-t border-linea pt-3">
          <p className="etiqueta">¿Qué pasa?</p>
          <div className="flex flex-wrap gap-2">
            {MOTIVOS.map((m) => (
              <button key={m} className={`min-h-11 rounded-md border px-3 text-sm font-bold ${motivo === m ? 'border-accion bg-[#e4ebf3]' : 'border-[#9aa9b9]'}`} onClick={() => setMotivo(m)}>{m}</button>
            ))}
          </div>
          <label className="sr-only" htmlFor={`m-${t.id}`}>Cuéntanos más</label>
          <input id={`m-${t.id}`} className="campo mt-2" placeholder="O escríbelo con tus palabras" value={motivo} maxLength={300} onChange={(e) => setMotivo(e.target.value)} />
          <button className="boton mt-2 w-full" disabled={ocupado || !motivo.trim()} onClick={() => correr(() => accionReportar(t.id, motivo), () => { setAyuda(false); alGuardar('Gerencia ya lo sabe. Te responderá aquí mismo.'); })}>
            Avisar a Gerencia
          </button>
        </div>
      )}
      {!t.tomadaPor && !t.bloqueo && !ayuda && (
        <button className="mt-2 min-h-11 w-full text-sm text-tinta-2 underline underline-offset-3" disabled={ocupado} onClick={() => correr(() => accionTomar(t.id))}>
          Estoy en eso
        </button>
      )}
      <Aviso aviso={aviso} />
    </li>
  );
}
