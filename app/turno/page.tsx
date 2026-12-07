import type {Metadata, Viewport} from 'next';
import {ChevronDown} from 'lucide-react';
import {Refrescar} from '@/componentes/refrescar.tsx';
import {Salir} from '@/componentes/salir.tsx';
import {Radar} from '@/componentes/heroe.tsx';
import {Vacio} from '@/componentes/ui.tsx';
import {empresaActual, requerir} from '@/lib/auth/cookies.ts';
import {cuando} from '@/lib/fechas.ts';
import {miTurno} from '@/nucleo/consultas.ts';
import {Lista} from './lista.tsx';
import {Marcar} from './marcar.tsx';

export const metadata: Metadata = {title: 'Mi turno'};
export const viewport: Viewport = {themeColor: '#1a4ae0'};

export default async function Turno() {
  const ctx = await requerir('empleado');
  const [e, t] = await Promise.all([empresaActual(), miTurno(ctx)]);
  const hora = (d: Date) => cuando(d, ctx.ahora, e.zonaHoraria);
  const primera = t.proximas.reduce<(typeof t.proximas)[number] | null>((a, b) => (!a || b.t.activaEn < a.t.activaEn ? b : a), null);

  return (
    <>
      <Refrescar segundos={45} />
      <header className="relative overflow-hidden panel-azul rounded-b-[28px]">
        <Radar className="-top-60 -right-52 w-[520px]" />
        <div className="relative mx-auto max-w-lg px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-5">
          <div className="flex items-start justify-between">
            <div>
              <h1 className="text-[1.75rem] font-medium tracking-[-0.035em]">Hola, {ctx.actor.nombre.split(' ')[0]}</h1>
              <p className="mt-0.5 text-white/85">{t.areas.map((a) => a.nombre).join(', ')}</p>
            </div>
            <Salir claro />
          </div>
          <Marcar enTurno={t.enTurno} />
        </div>
      </header>
      <main className="mx-auto max-w-lg px-4 pt-7 pb-28">
        <Lista
          tareas={t.activas.map((x) => ({
            id: x.t.id, titulo: x.t.titulo, detalle: x.t.detalle, contexto: `${x.operacion}, ${hora(x.inicio)}`, plazo: hora(x.t.venceEn),
            vencida: ctx.ahora > x.t.venceEn, margenCorto: x.t.margenCorto, evidencia: x.t.evidencia, requerida: x.t.cantidadRequerida, unidad: x.t.unidad,
            contada: x.t.cantidadContada, bloqueo: x.bloqueo, nota: x.t.nota, tomadaPor: x.tomo, esMia: x.t.tomadaPor === ctx.actor.id,
          }))}
          vacio={<Vacio titulo="Todo al día">{primera ? `Lo próximo: ${primera.t.titulo}, ${hora(primera.t.activaEn)}.` : 'Torre sigue pendiente. Cuando haya algo para tu área, aparecerá aquí.'}</Vacio>}
        />
        {t.proximas.length > 0 && (
          <details className="group mt-7">
            <summary className="flex min-h-12 cursor-pointer items-center justify-between text-xl font-semibold tracking-[-0.022em]">
              <span>Más adelante <span className="font-normal text-tinta-2">{t.proximas.length}</span></span> <ChevronDown size={20} className="transition-transform group-open:rotate-180" aria-hidden />
            </summary>
            <ul className="hoja mt-2 divide-y divide-linea">
              {[...t.proximas].sort((a, b) => a.t.activaEn.getTime() - b.t.activaEn.getTime()).map((x) => (
                <li key={x.t.id} className="px-4 py-3">
                  <p className="font-medium">{x.t.titulo}</p>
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
