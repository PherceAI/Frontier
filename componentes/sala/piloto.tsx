'use client';

import {accionPiloto} from '@/app/acciones.ts';
import type {Parte} from '@/nucleo/parte.ts';
import {Aviso} from '../ui.tsx';
import {usarAccion} from '../usar-accion.ts';

const cuantos = (que: string, n: number, uno: string, varios: string) => `${que} ${n} ${n === 1 ? uno : varios}`;

/** Cuánto hace Torre sin pedir permiso. Se enciende y se apaga aquí, y se ve quién lo encendió. */
export function Piloto({piloto, sola}: {piloto: string | null; sola: Parte['sola']}) {
  const {ocupado, aviso, correr} = usarAccion();
  const hizo = [sola.avisos && cuantos('mandó', sola.avisos, 'aviso', 'avisos'), sola.encargos && cuantos('repartió', sola.encargos, 'tarea', 'tareas'), sola.ordenes && cuantos('creó', sola.ordenes, 'orden', 'órdenes')].filter(Boolean) as string[];
  return (
    <section className="hoja p-5" aria-label="Piloto automático">
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-base" id="piloto">Piloto automático</h2>
        <button type="button" role="switch" aria-checked={Boolean(piloto)} aria-labelledby="piloto" disabled={ocupado} className="interruptor" onClick={() => correr(() => accionPiloto(!piloto))} />
      </div>
      <p className="mt-2 text-[0.8125rem] text-pretty text-tinta-2">{piloto
        ? `Encendido por ${piloto}. Si nadie contesta, Torre reparte la tarea a quien esté en turno con menos trabajo. Lo urgente de las otras aplicaciones lo convierte en orden.`
        : 'Apagado: Torre avisa, insiste y te pregunta antes de mover a alguien. Enciéndelo para que reparta sola lo que nadie contesta.'}</p>
      {hizo.length > 0 && <p className="mt-3 border-t border-linea pt-3 text-[0.8125rem]">Hoy, por su cuenta, <span className="font-medium">{new Intl.ListFormat('es').format(hizo)}</span>.</p>}
      <Aviso aviso={aviso} />
    </section>
  );
}
