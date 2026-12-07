import type {Metadata, Viewport} from 'next';
import {Campana} from '@/componentes/campana.tsx';
import {avisosDe} from '@/componentes/marco.tsx';
import {Refrescar} from '@/componentes/refrescar.tsx';
import {Salir} from '@/componentes/salir.tsx';
import {empresaActual, requerir} from '@/lib/auth/cookies.ts';
import {cuando} from '@/lib/fechas.ts';
import {miTurno} from '@/nucleo/consultas.ts';
import {Enfoque} from './enfoque.tsx';
import {Marcar} from './marcar.tsx';

export const metadata: Metadata = {title: 'Mi turno'};
export const viewport: Viewport = {themeColor: '#0d1a47'};

export default async function Turno() {
  const ctx = await requerir('empleado');
  const [e, t, avisos] = await Promise.all([empresaActual(), miTurno(ctx), avisosDe(ctx)]);
  const hora = (d: Date) => cuando(d, ctx.ahora, e.zonaHoraria);
  return (
    <div className="noche flex min-h-dvh flex-col cabina">
      <Refrescar segundos={30} />
      <header className="mx-auto w-full max-w-lg px-5 pt-[max(1rem,env(safe-area-inset-top))]">
        <div className="flex flex-wrap items-center gap-2">
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate text-xl font-semibold tracking-[-0.025em]">Hola, {ctx.actor.nombre.split(' ')[0]}</p>
            <p className="truncate text-sm text-white/85">{t.enTurno && 'En turno. '}{t.areas.map((a) => a.nombre).join(', ')}</p>
          </div>
          <Marcar enTurno={t.enTurno} />
          <Campana avisos={avisos} empleado claro />
          <Salir claro />
        </div>
      </header>
      <Enfoque
        hechas={t.hechas} ahora={ctx.ahora}
        tareas={t.activas.map((x) => ({
          id: x.t.id, titulo: x.t.titulo, detalle: x.t.detalle, evento: x.operacion, empieza: hora(x.inicio), plazo: hora(x.t.venceEn), venceEn: x.t.venceEn, areaClave: x.areaClave,
          vencida: ctx.ahora > x.t.venceEn, margenCorto: x.t.margenCorto, evidencia: x.t.evidencia, requerida: x.t.cantidadRequerida, unidad: x.t.unidad,
          contada: x.t.cantidadContada, bloqueo: x.bloqueo, nota: x.t.nota, cambio: x.t.cambio, tomadaPor: x.tomo, esMia: x.t.tomadaPor === ctx.actor.id,
        }))}
        luego={[...t.proximas].sort((a, b) => a.t.activaEn.getTime() - b.t.activaEn.getTime()).map((x) => ({id: x.t.id, titulo: x.t.titulo, evento: x.operacion, hora: hora(x.t.activaEn), areaClave: x.areaClave}))}
      />
    </div>
  );
}
