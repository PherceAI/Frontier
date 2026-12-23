'use client';

import {useState} from 'react';
import {accionCancelar, accionPago, accionPedirExcepcion, accionResolverExcepcion} from '@/app/acciones.ts';
import {Aviso} from '@/componentes/ui.tsx';
import {usarAccion} from '@/componentes/usar-accion.ts';

type Panel = 'pago' | 'excepcion' | 'cancelar' | null;

export function AccionesExpediente({id, saldo, puedeExcepcion, puedeCancelar}: {id: string; saldo: boolean; puedeExcepcion: boolean; puedeCancelar: boolean}) {
  const [panel, setPanel] = useState<Panel>(null);
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const {ocupado, aviso, correr} = usarAccion();
  const abrir = (p: Panel) => { setPanel(panel === p ? null : p); setA(''); setB(''); };
  const enviar = (e: React.FormEvent) => {
    e.preventDefault();
    correr(() => (panel === 'pago' ? accionPago(id, a, b) : panel === 'excepcion' ? accionPedirExcepcion(id, a) : accionCancelar(id, a)), () => abrir(null));
  };
  return (
    <div className="mt-3">
      <div className="grid gap-2">
        {saldo && <button className="boton" aria-expanded={panel === 'pago'} onClick={() => abrir('pago')}>Registrar pago</button>}
        {puedeExcepcion && <button className="boton boton-2" aria-expanded={panel === 'excepcion'} onClick={() => abrir('excepcion')}>Pedir excepción</button>}
        {puedeCancelar && <button className="min-h-9 rounded-xl text-[0.8125rem] text-tinta-2 transition-colors duration-100 hover:bg-rojo-suave [@media(pointer:coarse)]:min-h-11 hover:text-rojo-tinta" aria-expanded={panel === 'cancelar'} onClick={() => abrir('cancelar')}>Cancelar reserva</button>}
      </div>
      {panel && (
        <form key={panel} onSubmit={enviar} className="mt-3 space-y-3 border-t border-linea pt-4">
          {panel === 'pago' ? (
            <div className="grid gap-3">
              <div><label className="etiqueta" htmlFor="monto">Monto recibido</label><input id="monto" className="campo" inputMode="decimal" placeholder="600" value={a} onChange={(e) => setA(e.target.value)} autoFocus required /></div>
              <div><label className="etiqueta" htmlFor="referencia">Comprobante (opcional)</label><input id="referencia" className="campo" placeholder="Transferencia 4521" value={b} maxLength={120} onChange={(e) => setB(e.target.value)} /></div>
            </div>
          ) : (
            <div>
              <label className="etiqueta" htmlFor="motivo">{panel === 'excepcion' ? '¿Por qué confirmar sin anticipo?' : '¿Por qué se cancela?'}</label>
              <input id="motivo" className="campo" value={a} maxLength={300} onChange={(e) => setA(e.target.value)} autoFocus required />
              <p className="mt-1 text-sm text-tinta-2">{panel === 'excepcion' ? 'Queda registrado quién la pidió y quién la aprobó.' : 'Se libera el espacio y se cancelan las tareas abiertas. No se puede deshacer.'}</p>
            </div>
          )}
          <button className={`boton w-full ${panel === 'cancelar' ? 'boton-peligro' : ''}`} disabled={ocupado}>
            {ocupado ? 'Guardando…' : panel === 'pago' ? 'Guardar pago' : panel === 'excepcion' ? 'Enviar solicitud' : 'Sí, cancelar la reserva'}
          </button>
        </form>
      )}
      <Aviso aviso={aviso} />
    </div>
  );
}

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
