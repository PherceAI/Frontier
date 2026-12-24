import type {Metadata, Viewport} from 'next';
import {Campana} from '@/componentes/campana.tsx';
import {avisosDe} from '@/componentes/marco.tsx';
import {Refrescar} from '@/componentes/refrescar.tsx';
import {Salir} from '@/componentes/salir.tsx';
import {Avatar} from '@/componentes/ui.tsx';
import {empresaActual, requerir} from '@/lib/auth/cookies.ts';
import {cuando, faltan} from '@/lib/fechas.ts';
import {miTurno} from '@/nucleo/consultas.ts';
import {pasaAlRelevo, respondida} from '@/nucleo/cumplimiento.ts';
import {Enfoque} from './enfoque.tsx';
import {Marcar} from './marcar.tsx';

export const metadata: Metadata = {title: 'Mi turno'};
export const viewport: Viewport = {themeColor: '#17614a'};

export default async function Turno() {
  const ctx = await requerir('empleado');
  const [e, t, avisos] = await Promise.all([empresaActual(), miTurno(ctx), avisosDe(ctx)]);
  const hora = (d: Date) => cuando(d, ctx.ahora, e.zonaHoraria);
  const yo = ctx.actor.id;
  const deja = t.activas.filter((x) => x.t.tomadaPor === yo && x.t.estado !== 'bloqueada' && pasaAlRelevo(x.t, ctx.ahora)).map((x) => ({id: x.t.id, titulo: x.t.titulo, plazo: hora(x.t.venceEn)}));
  return (
    <div className="flex min-h-dvh flex-col">
      <Refrescar segundos={30} />
      <Enfoque
        cabecera={(
          <div className="flex flex-wrap items-center gap-1">
            <Avatar nombre={ctx.actor.nombre} className="mr-2 size-10 text-sm" />
            <div className="min-w-0 flex-1 leading-tight">
              <p className="truncate font-medium">Hola, {ctx.actor.nombre.split(' ')[0]}</p>
              <p className="mt-0.5 truncate text-[0.8125rem] text-tinta-2">{[t.enTurno ? 'En turno' : 'Fuera de turno', ...t.areas.map((a) => a.nombre)].join(', ')}</p>
            </div>
            <Marcar enTurno={t.enTurno} deja={deja} />
            <Campana avisos={avisos} empleado />
            <Salir />
          </div>
        )}
        sinArea={!t.areas.length} hechas={t.hechas} ahora={ctx.ahora}
        tareas={t.activas.map((x) => ({
          id: x.t.id, titulo: x.t.titulo, detalle: x.t.detalle, evento: x.operacion, empieza: hora(x.inicio), plazo: hora(x.t.venceEn), venceEn: x.t.venceEn, areaClave: x.areaClave,
          vencida: ctx.ahora > x.t.venceEn, margenCorto: x.t.margenCorto, evidencia: x.t.evidencia, requerida: x.t.cantidadRequerida, unidad: x.t.unidad,
          contada: x.t.cantidadContada, bloqueo: x.bloqueo, nota: x.t.nota, cambio: x.t.cambio,
          grupo: `${x.t.operacionId}:${x.t.areaId}`, area: x.area, puntos: x.t.puntos, relevo: x.t.relevo, devuelta: x.t.estado === 'reconfirmar' && !x.t.cambio,
          tomadaPor: x.tomo, esMia: x.t.tomadaPor === yo && x.t.tomadaEn !== null, deOtro: x.deOtro, encargo: x.t.tomadaPor === yo && !x.t.tomadaEn ? x.encargo?.split(' ')[0] ?? 'Gerencia' : null,
          pregunta: x.t.tomadaPor === yo && x.t.tomadaEn !== null && !respondida(x.t), ayuda: x.atiende ? `${x.atiende.split(' ')[0]} lo está viendo` : x.avisadoEn ? `Gerencia lo sabe ${ctx.ahora.getTime() - x.avisadoEn.getTime() < 60_000 ? 'desde ahora' : `desde ${faltan(x.avisadoEn, ctx.ahora)}`}` : null,
        }))}
        luego={[...t.proximas].sort((a, b) => a.t.activaEn.getTime() - b.t.activaEn.getTime()).map((x) => ({id: x.t.id, titulo: x.t.titulo, evento: x.operacion, hora: hora(x.t.activaEn), areaClave: x.areaClave}))}
      />
    </div>
  );
}
