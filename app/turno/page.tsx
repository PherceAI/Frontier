import type {Metadata} from 'next';
import {ChevronDown} from 'lucide-react';
import {Refrescar} from '@/componentes/refrescar.tsx';
import {Salir} from '@/componentes/salir.tsx';
import {Vacio} from '@/componentes/ui.tsx';
import {empresaActual, requerir} from '@/lib/auth/cookies.ts';
import {cuando} from '@/lib/fechas.ts';
import {miTurno} from '@/nucleo/consultas.ts';
import {Lista} from './lista.tsx';
import {Marcar} from './marcar.tsx';

export const metadata: Metadata = {title: 'Mi turno'};

export default async function Turno() {
  const ctx = await requerir('empleado');
  const [e, t] = await Promise.all([empresaActual(), miTurno(ctx)]);
  const hora = (d: Date) => cuando(d, ctx.ahora, e.zonaHoraria);
  const primera = t.proximas.reduce<(typeof t.proximas)[number] | null>((a, b) => (!a || b.t.activaEn < a.t.activaEn ? b : a), null);

  return (
    <>
      <Refrescar segundos={45} />
      <header className="bg-accion text-white">
        <div className="mx-auto max-w-lg px-4 pt-4 pb-5">
          <div className="flex items-start justify-between">
            <div>
              <h1 className="text-xl">Hola, {ctx.actor.nombre.split(' ')[0]}</h1>
              <p className="text-white/80">{t.areas.map((a) => a.nombre).join(', ')}</p>
            </div>
            <Salir claro />
          </div>
          <Marcar enTurno={t.enTurno} />
        </div>
      </header>
      <main className="mx-auto max-w-lg px-4 py-5">
        <Lista
          tareas={t.activas.map((x) => ({
            id: x.t.id, titulo: x.t.titulo, detalle: x.t.detalle, contexto: `${x.operacion}, ${hora(x.inicio)}`, plazo: hora(x.t.venceEn),
            vencida: ctx.ahora > x.t.venceEn, margenCorto: x.t.margenCorto, evidencia: x.t.evidencia, requerida: x.t.cantidadRequerida, unidad: x.t.unidad,
            contada: x.t.cantidadContada, bloqueo: x.bloqueo, nota: x.t.nota, tomadaPor: x.tomo, esMia: x.t.tomadaPor === ctx.actor.id,
          }))}
          vacio={<Vacio titulo="Todo al día">{primera ? `Lo próximo: ${primera.t.titulo}, ${hora(primera.t.activaEn)}.` : 'Cuando haya algo para tu área, aparecerá aquí.'}</Vacio>}
        />
        {t.proximas.length > 0 && (
          <details className="group mt-6">
            <summary className="flex min-h-12 cursor-pointer items-center justify-between font-bold">
              Más adelante ({t.proximas.length}) <ChevronDown size={20} className="transition-transform group-open:rotate-180" aria-hidden />
            </summary>
            <ul className="hoja divide-y divide-linea">
              {[...t.proximas].sort((a, b) => a.t.activaEn.getTime() - b.t.activaEn.getTime()).map((x) => (
                <li key={x.t.id} className="px-4 py-3">
                  <p className="font-bold">{x.t.titulo}</p>
                  <p className="text-sm text-tinta-2">{x.operacion}. Se activa {hora(x.t.activaEn)}</p>
                </li>
              ))}
            </ul>
          </details>
        )}
      </main>
    </>
  );
}
