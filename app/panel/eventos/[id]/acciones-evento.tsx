'use client';

import {useRef, useState} from 'react';
import {accionAnularPago, accionCancelar, accionPago, accionPedirExcepcion, accionResolverExcepcion, accionResponsable} from '@/app/acciones.ts';
import {CameraIcon, CheckIcon, CopyIcon, WhatsappLogoIcon, XIcon} from '@/componentes/iconos.ts';
import {Aviso} from '@/componentes/ui.tsx';
import {usarAccion} from '@/componentes/usar-accion.ts';
import {achicar} from '@/lib/achicar.ts';
import {enCampo} from '@/lib/cotizar.ts';
import {dinero} from '@/lib/dinero.ts';
import {enlaceWhatsApp} from '@/lib/whatsapp.ts';

/** Una hoja que sube desde abajo, con una sola cosa por hacer. */
function Hoja({titulo, boton, clase, children}: {titulo: string; boton: React.ReactNode; clase: string; children: (cerrar: () => void) => React.ReactNode}) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const [vez, setVez] = useState(0);
  const cerrar = () => dialogo.current?.close();
  return (
    <>
      <button type="button" className={clase} onClick={() => { setVez(vez + 1); dialogo.current?.showModal(); }}>{boton}</button>
      <dialog ref={dialogo} aria-label={titulo} onClick={(e) => e.target === e.currentTarget && cerrar()}
        className="cajon fixed inset-x-0 top-auto bottom-0 m-0 max-h-[92dvh] w-full max-w-none overflow-y-auto overscroll-contain rounded-t-3xl bg-papel text-tinta sm:inset-0 sm:m-auto sm:h-fit sm:w-[28rem] sm:rounded-3xl">
        <div key={vez} className="p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <div className="mb-4 flex items-center justify-between gap-3"><h2 className="text-xl">{titulo}</h2><button type="button" className="boton boton-icono -mr-2" aria-label="Cerrar" onClick={cerrar}><XIcon size={20} /></button></div>
          {vez > 0 && children(cerrar)}
        </div>
      </dialog>
    </>
  );
}

const MEDIOS = [['transferencia', 'Transferencia'], ['efectivo', 'Efectivo'], ['tarjeta', 'Tarjeta']] as const;

/** Cuánto, cómo y la foto. El monto que falta ya viene puesto. */
export function RegistrarPago({id, falta, saldo, clase}: {id: string; /** Lo que falta para el anticipo, si aún no se confirma. */ falta: number; saldo: number; clase: string}) {
  return <Hoja titulo="¿Cuánto pagó?" boton="Registrar un pago" clase={clase}>{(cerrar) => <FormularioPago id={id} falta={falta} saldo={saldo} cerrar={cerrar} />}</Hoja>;
}

function FormularioPago({id, falta, saldo, cerrar}: {id: string; falta: number; saldo: number; cerrar: () => void}) {
  // Uno por hoja abierta: si la señal falla y se toca dos veces, el pago se guarda una sola.
  const [pago] = useState(() => crypto.randomUUID());
  const montos = [...(falta > 0 && falta < saldo ? [{texto: 'El anticipo', centavos: falta}] : []), {texto: falta > 0 ? 'Todo' : 'Lo que falta', centavos: saldo}];
  const [monto, setMonto] = useState(enCampo(montos[0].centavos));
  const [medio, setMedio] = useState<string | null>(null);
  const [foto, setFoto] = useState<File | null>(null);
  const {ocupado, aviso, correr} = usarAccion();
  const guardar = async (e: React.FormEvent) => {
    e.preventDefault();
    const f = new FormData();
    f.set('id', id); f.set('pago', pago); f.set('monto', monto); f.set('medio', medio ?? '');
    if (foto) f.set('foto', await achicar(foto), 'comprobante.jpg');
    correr(() => accionPago(f), cerrar);
  };
  return (
    <form onSubmit={guardar} className="grid gap-5">
      <div>
        <div className="mb-2.5 flex flex-wrap gap-2">{montos.map((m) => <button key={m.texto} type="button" className="pildora text-base" aria-pressed={monto === enCampo(m.centavos)} onClick={() => setMonto(enCampo(m.centavos))}>{m.texto}: {dinero(m.centavos)}</button>)}</div>
        <input className="campo text-xl font-medium" inputMode="decimal" aria-label="Cuánto pagó, en dólares" value={monto} onChange={(e) => setMonto(e.target.value)} required />
      </div>
      <div><p className="etiqueta">¿Cómo pagó?</p><div className="grid grid-cols-3 gap-2">{MEDIOS.map(([clave, nombre]) => <button key={clave} type="button" className="pildora min-h-12 justify-center px-1" aria-pressed={medio === clave} onClick={() => setMedio(clave)}>{nombre}</button>)}</div></div>
      <label className="boton boton-2 boton-grande cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-marca">
        {foto ? <CheckIcon size={19} weight="bold" aria-hidden /> : <CameraIcon size={20} aria-hidden />}{foto ? 'Foto lista. Tocar para cambiarla' : 'Foto del comprobante'}
        <input type="file" accept="image/*" className="sr-only" onChange={(e) => setFoto(e.target.files?.[0] ?? null)} />
      </label>
      <div><button className="boton boton-marca boton-grande w-full" disabled={ocupado || !medio}>{ocupado ? 'Guardando…' : medio ? 'Guardar el pago' : 'Toca cómo pagó'}</button><Aviso aviso={aviso} /></div>
    </form>
  );
}

/** WhatsApp se abre con el mensaje escrito y el enlace. Lo manda la persona. */
export function EnviarCotizacion({ruta, contacto, saludo, clase, texto = 'Enviar por WhatsApp'}: {ruta: string; contacto: string | null; saludo: string; clase: string; texto?: string}) {
  const [copiado, setCopiado] = useState(false);
  const enlace = () => location.origin + ruta;
  return (
    <span className="grid gap-1">
      <a className={clase} href={ruta} target="_blank" rel="noreferrer" onClick={(e) => { e.preventDefault(); window.open(enlaceWhatsApp(`${saludo}\n${enlace()}`, contacto), '_blank', 'noopener'); }}><WhatsappLogoIcon size={20} aria-hidden /> {texto}</a>
      <span className={`flex flex-wrap gap-x-4 ${clase === 'quieto' ? '' : 'justify-center'}`}>
        <button type="button" className="quieto" onClick={() => navigator.clipboard.writeText(enlace()).then(() => setCopiado(true)).catch(() => window.prompt('Copia el enlace', enlace()))}>{copiado ? <CheckIcon size={16} aria-hidden /> : <CopyIcon size={16} aria-hidden />}{copiado ? 'Copiado' : 'Copiar el enlace'}</button>
        <a className="quieto" href={ruta} target="_blank" rel="noreferrer">Ver como el cliente</a>
      </span>
    </span>
  );
}

export function AnularPago({id, monto}: {id: string; monto: string}) {
  const [seguro, setSeguro] = useState(false);
  const {ocupado, aviso, correr} = usarAccion();
  if (!seguro) return <button type="button" className="quieto" onClick={() => setSeguro(true)}>Está mal</button>;
  return (
    <span className="flex flex-wrap items-center gap-2 pt-1 pb-2">
      <span className="w-full">¿Anular este pago de {monto}?</span>
      <button type="button" className="boton boton-peligro boton-chico" disabled={ocupado} onClick={() => correr(() => accionAnularPago(id))}>Sí, anular</button><button type="button" className="boton boton-2 boton-chico" onClick={() => setSeguro(false)}>No</button>
      <Aviso aviso={aviso} />
    </span>
  );
}

/** Quién responde por el evento. */
export function Responsable({id, actual, gente}: {id: string; actual: string; gente: {id: string; nombre: string}[]}) {
  const {ocupado, aviso, correr} = usarAccion();
  return (
    <Hoja titulo="¿Quién responde?" boton="Cambiar" clase="quieto">{(cerrar) => (
      <div className="grid gap-2">
        {gente.map((g) => <button key={g.id} type="button" disabled={ocupado} aria-pressed={g.id === actual} className="pildora min-h-12 justify-between text-base" onClick={() => correr(() => accionResponsable(id, g.id), cerrar)}>{g.nombre}{g.id === actual && <CheckIcon size={18} weight="bold" aria-hidden />}</button>)}
        <Aviso aviso={aviso} />
      </div>
    )}</Hoja>
  );
}

function ConMotivo({titulo, boton, clase, pregunta, nota, enviar, accion}: {titulo: string; boton: string; clase: string; pregunta: string; nota: string; enviar: string; accion: (motivo: string) => ReturnType<typeof accionCancelar>}) {
  const [motivo, setMotivo] = useState('');
  const {ocupado, aviso, correr} = usarAccion();
  return (
    <Hoja titulo={titulo} boton={boton} clase={clase}>{(cerrar) => (
      <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); correr(() => accion(motivo), cerrar); }}>
        <div><label className="etiqueta" htmlFor="motivo">{pregunta}</label><input id="motivo" className="campo" value={motivo} maxLength={300} onChange={(e) => setMotivo(e.target.value)} autoFocus required /><p className="mt-1.5 text-sm text-tinta-2">{nota}</p></div>
        <div><button className="boton boton-grande w-full" disabled={ocupado}>{ocupado ? 'Guardando…' : enviar}</button><Aviso aviso={aviso} /></div>
      </form>
    )}</Hoja>
  );
}

export const CancelarEvento = ({id}: {id: string}) => <ConMotivo titulo="Cancelar el evento" boton="Cancelar el evento" clase="quieto text-rojo-tinta" pregunta="¿Por qué se cancela?" nota="El lugar queda libre y se quitan las tareas del equipo. No se puede deshacer." enviar="Sí, cancelar" accion={(m) => accionCancelar(id, m)} />;
export const PedirExcepcion = ({id}: {id: string}) => <ConMotivo titulo="Confirmar sin anticipo" boton="Confirmar sin anticipo" clase="quieto" pregunta="¿Por qué?" nota="Le llega al dueño para que lo apruebe." enviar="Pedir permiso" accion={(m) => accionPedirExcepcion(id, m)} />;

export function ResolverAqui({id}: {id: string}) {
  const {ocupado, aviso, correr} = usarAccion();
  return (
    <div className="mt-3">
      <div className="flex gap-2">
        <button className="boton flex-1" disabled={ocupado} onClick={() => correr(() => accionResolverExcepcion(id, true))}>Aprobar</button>
        <button className="boton boton-2 flex-1" disabled={ocupado} onClick={() => correr(() => accionResolverExcepcion(id, false))}>Rechazar</button>
      </div>
      <Aviso aviso={aviso} />
    </div>
  );
}
