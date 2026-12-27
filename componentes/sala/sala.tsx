'use client';

import {useState, type ReactNode} from 'react';
import type {Parte} from '@/nucleo/parte.ts';
import {Dibujo, Ser} from '../ser.tsx';
import {Asuntos, Guardado, usarPendientes} from './asuntos.tsx';
import {Mapa, Tablerito, type Movimiento} from './mapa.tsx';
import {Consola, Habla, Respuesta, usarVoz} from './voz.tsx';

const SUGERENCIAS = ['¿Cómo va todo?', '¿Quién está en turno?', '¿Qué hay mañana?', 'Encárgale a…'];

/** En pantalla grande se ve todo a la vez. En el teléfono, una parte: la sala nunca es una página larguísima. */
const VISTAS = [['casa', 'La casa'], ['aplicaciones', 'Aplicaciones'], ['vivo', 'En vivo'], ['agenda', 'Agenda']] as const;
type Vista = (typeof VISTAS)[number][0];

type Sabe = Pick<Parte, 'saluda' | 'dice' | 'animo' | 'areas' | 'personas' | 'asuntos' | 'ahora'> & {movimientos: Movimiento[]; fijado: [string, string][]};

/** El centro de mando. En pantalla grande, la casa conectada alrededor de Torre y lo que está pasando a un lado; en el teléfono, su tarjeta. Lo que espera una decisión queda guardado y se abre si alguien lo quiere ver. */
export function Sala({p, zona, cifras, partes}: {p: Sabe; zona: string; /** En el teléfono van después de hablarle. */ cifras: ReactNode; partes: Record<Exclude<Vista, 'casa'>, ReactNode>}) {
  const [vista, setVista] = useState<Vista>('casa');
  const ver = (v: Vista) => (vista === v ? '' : 'max-lg:hidden');
  const voz = usarVoz(p.animo);
  const pendientes = usarPendientes(p.asuntos);
  const [abierto, setAbierto] = useState(false);
  const guardado = {lista: pendientes.lista, abierto, alTocar: () => setAbierto(!abierto)};
  const elegibles = p.areas.map(({id, clave, nombre}) => ({id, clave, nombre}));
  const comun = {areas: elegibles, gente: p.personas, zona, ahora: p.ahora};
  const porArea = (a: {nombre: string}) => void voz.preguntar(`¿Cómo va ${a.nombre}?`);
  return (
    // En pantalla grande son dos columnas que crecen cada una a su paso; en el teléfono, una sola fila en el orden en que se usa.
    <div className="grid grid-cols-1 items-start gap-x-6 xl:grid-cols-[minmax(0,1fr)_25rem]">
      <div className="min-w-0 max-xl:contents">
        {/* En el teléfono habla sobre el naranja, de borde a borde: hace una sola pieza con la franja de la app central. */}
        <div className="order-1 min-w-0 max-lg:-mx-4 sm:max-lg:-mx-6 max-lg:-mt-6 max-lg:pintada">
          <div className="max-lg:hidden"><Mapa areas={p.areas} movimientos={p.movimientos} ahora={p.ahora} pensando={voz.pensando} alElegir={porArea}><Ser estado={voz.estado} className="size-[8rem]" /></Mapa></div>
          {!voz.contesta && <Dibujo className="lg:hidden" pensando={voz.pensando} dice={voz.hecho ?? p.dice[0]} />}
          <div className={`mx-auto max-w-[46rem] max-lg:p-4 lg:mt-3 ${voz.contesta ? '' : 'max-lg:pb-5'}`}>
            <div className="relative lg:flex lg:justify-center lg:text-center">
              <Ser estado={voz.estado} className="!absolute top-0 left-0 size-15 lg:hidden" />
              <Habla voz={voz} saluda={p.saluda} dice={p.dice} />
            </div>
            <Respuesta voz={voz} {...comun} />
            <div className="mt-5 max-lg:hidden"><Consola voz={voz} sugerencias={SUGERENCIAS} /></div>
            <div className="mt-4 lg:text-center xl:hidden"><Guardado {...guardado} /></div>
          </div>
        </div>
        <div className={`order-6 min-w-0 lg:mt-10 ${ver('aplicaciones')}`}>{partes.aplicaciones}</div>
        <div className={`order-8 min-w-0 lg:mt-10 ${ver('agenda')}`}>{partes.agenda}</div>
      </div>
      <div className="min-w-0 max-xl:contents">
        <div className="mb-4 max-xl:hidden"><Guardado {...guardado} className="w-full justify-between bg-papel" /></div>
        {abierto && <Asuntos pendientes={pendientes} fijado={p.fijado} {...comun} alLograr={voz.celebrar} />}
        <div className="order-3 mt-4 lg:hidden"><Consola voz={voz} id="consola-tel" sugerencias={SUGERENCIAS} /></div>
        <div className="order-4 mt-6 lg:hidden">{cifras}</div>
        <div className="order-5 mt-6 mb-4 grid grid-cols-[auto_auto_auto_auto] rounded-lg bg-gris p-1 lg:hidden" role="group" aria-label="Qué ver">
          {VISTAS.map(([v, nombre]) => <button key={v} type="button" aria-pressed={vista === v} onClick={() => setVista(v)} className="min-h-11 rounded-md px-1.5 text-[0.8125rem] font-medium text-tinta-2 transition-colors duration-100 aria-pressed:bg-papel aria-pressed:text-tinta">{nombre}</button>)}
        </div>
        <div className={`order-6 lg:hidden ${ver('casa')}`}><h2 className="sr-only">La casa ahora</h2><Tablerito areas={p.areas} ahora={p.ahora} alElegir={porArea} /></div>
        <div className={`order-7 min-w-0 lg:mt-10 xl:mt-0 ${ver('vivo')}`}>{partes.vivo}</div>
      </div>
    </div>
  );
}
