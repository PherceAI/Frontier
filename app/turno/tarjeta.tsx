'use client';

import {useState} from 'react';
import {Camera, ChevronDown, CircleCheck, Hash, LifeBuoy, Minus, Plus, Check} from 'lucide-react';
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

interface Props {t: DatosTarjeta; abierta: boolean; alTocar: () => void; alGuardar: (mensaje: string) => void}

export function Tarjeta({t, abierta, alTocar, alGuardar}: Props) {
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

  const Icono = t.evidencia === 'foto' ? Camera : t.evidencia === 'numero' ? Hash : CircleCheck;

  return (
    <li className="hoja overflow-hidden">
      <h3>
        <button type="button" aria-expanded={abierta} onClick={alTocar} className="flex w-full items-center gap-3.5 p-4 text-left">
          <span className={`flex size-12 shrink-0 items-center justify-center rounded-2xl ${t.bloqueo ? 'bg-amarillo-suave text-amarillo-tinta' : t.vencida ? 'bg-naranja-suave text-naranja-tinta' : 'bg-azul-suave text-azul'}`}><Icono size={21} strokeWidth={1.8} aria-hidden /></span>
          <span className="min-w-0 flex-1">
            <span className="block text-[1.0625rem] leading-snug">{t.titulo}</span>
            <span className={`mt-0.5 block text-sm font-normal tracking-normal ${t.bloqueo ? 'text-amarillo-tinta' : t.vencida ? 'text-naranja-tinta' : 'text-tinta-2'}`}>{t.bloqueo ?? (t.vencida ? 'Se pasó la hora. ¿Algo te frena?' : `Hasta ${t.plazo}`)}</span>
          </span>
          <ChevronDown size={20} className={`shrink-0 text-tinta-3 transition-transform duration-200 ${abierta ? 'rotate-180' : ''}`} aria-hidden />
        </button>
      </h3>

      {abierta && (
        <div className="entra px-4 pb-4">
          <p className="font-medium">{t.contexto}</p>
          {t.detalle && <p className="mt-1 text-tinta-2">{t.detalle}</p>}
          {t.margenCorto && !t.vencida && !t.bloqueo && <p className="mt-1 text-tinta-2">Se confirmó hace poco, por eso el tiempo es corto.</p>}
          {t.nota && !t.bloqueo && <p className="mt-3 rounded-2xl bg-verde-suave px-4 py-3 text-verde-tinta"><b>Gerencia:</b> {t.nota}</p>}
          {t.bloqueo && <p className="mt-3 rounded-2xl bg-amarillo-suave px-4 py-3 text-amarillo-tinta">Gerencia ya lo sabe. Si se arregla, {t.evidencia === 'numero' ? 'cuenta otra vez' : 'márcala lista'}.</p>}
          {t.tomadaPor && !t.bloqueo && <p className="mt-2 text-sm text-tinta-2">{t.esMia ? 'Estás en eso.' : `${t.tomadaPor} está en eso.`}</p>}

          {t.evidencia === 'numero' && (
            <div className="mt-5">
              <label className="block text-center text-sm text-tinta-2" htmlFor={`n-${t.id}`}>¿Cuántos hay? Se necesitan {t.requerida}</label>
              <div className="mt-2 flex items-center gap-2 rounded-[20px] bg-suave p-2">
                <button type="button" className="boton boton-2 size-14 rounded-[14px] px-0" aria-label="Uno menos" onClick={() => mover(-1)}><Minus size={20} /></button>
                <input id={`n-${t.id}`} className="h-14 min-w-0 flex-1 rounded-[14px] bg-transparent text-center text-[2.25rem] leading-none font-semibold tracking-[-0.04em] placeholder:text-[#7f8cab]" inputMode="numeric" placeholder="0" value={cantidad}
                  onChange={(e) => setCantidad(e.target.value.replace(/\D/g, '').slice(0, 6))} />
                <button type="button" className="boton boton-2 size-14 rounded-[14px] px-0" aria-label="Uno más" onClick={() => mover(1)}><Plus size={20} /></button>
              </div>
            </div>
          )}

          <div className="mt-4 grid gap-2">
            {t.evidencia === 'foto' ? (
              <label className={`boton boton-grande focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-foco ${ocupado ? 'pointer-events-none opacity-60' : ''}`}>
                <Camera size={20} aria-hidden /> {ocupado ? 'Enviando foto…' : 'Tomar foto y terminar'}
                <input type="file" accept="image/*" capture="environment" className="sr-only" disabled={ocupado}
                  onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) enviar(f); }} />
              </label>
            ) : (
              <button className="boton boton-grande" disabled={ocupado || repetido || (t.evidencia === 'numero' && !escrito)} onClick={() => enviar()}>
                {falta && !repetido ? <LifeBuoy size={20} aria-hidden /> : <Check size={20} strokeWidth={2.25} aria-hidden />}
                {ocupado ? 'Guardando…' : repetido ? 'Ya avisaste' : falta ? `Avisar que faltan ${falta}` : 'Listo'}
              </button>
            )}
            {!t.bloqueo && (
              <div className="grid grid-cols-2 gap-2 only:grid-cols-1">
                <button className={`boton boton-2 boton-grande px-2 ${t.tomadaPor ? 'col-span-2' : ''}`} aria-expanded={ayuda} onClick={() => setAyuda(!ayuda)}>Necesito ayuda</button>
                {!t.tomadaPor && <button className="boton boton-2 boton-grande px-2" disabled={ocupado} onClick={() => correr(() => accionTomar(t.id))}>Estoy en eso</button>}
              </div>
            )}
          </div>

          {ayuda && !t.bloqueo && (
            <div className="entra mt-5 border-t border-linea pt-5">
              <p className="etiqueta">¿Qué pasa?</p>
              <div className="flex flex-wrap gap-2">
                {MOTIVOS.map((m) => (
                  <button key={m} aria-pressed={motivo === m} className="min-h-11 rounded-full border border-linea-2 px-4 text-sm font-medium transition-colors aria-pressed:border-azul aria-pressed:bg-azul aria-pressed:text-white" onClick={() => setMotivo(m)}>{m}</button>
                ))}
              </div>
              <label className="sr-only" htmlFor={`m-${t.id}`}>Cuéntanos más</label>
              <input id={`m-${t.id}`} className="campo mt-3" placeholder="O escríbelo con tus palabras" value={motivo} maxLength={300} onChange={(e) => setMotivo(e.target.value)} />
              <button className="boton boton-grande mt-3 w-full" disabled={ocupado || !motivo.trim()} onClick={() => correr(() => accionReportar(t.id, motivo), () => { setAyuda(false); alGuardar('Gerencia ya lo sabe. Te responderá aquí mismo.'); })}>
                Avisar a Gerencia
              </button>
            </div>
          )}
          <Aviso aviso={aviso} />
        </div>
      )}
    </li>
  );
}
