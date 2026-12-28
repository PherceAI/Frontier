import type {Metadata, Viewport} from 'next';
import Link from 'next/link';
import {Campana} from '@/componentes/campana.tsx';
import {CalendarBlankIcon} from '@/componentes/iconos.ts';
import {avisosDe} from '@/componentes/marco.tsx';
import {Avatar} from '@/componentes/ui.tsx';
import {Vivo} from '@/componentes/vivo.tsx';
import {empresaActual, requerir} from '@/lib/auth/cookies.ts';
import {aUtc, cuando, faltan, fechaLocal, horaLocal, saludo, sumarDias} from '@/lib/fechas.ts';
import {comoVa, loQuePaso} from '@/lib/pedido.ts';
import {agenda, type EventoDelEquipo} from '@/nucleo/agenda.ts';
import {catalogo, miTurno} from '@/nucleo/consultas.ts';
import {pasaAlRelevo, respondida} from '@/nucleo/cumplimiento.ts';
import {loQueMasPide, misPedidos} from '@/nucleo/encargos.ts';
import {fuentesDe, loMioEnOtras} from '@/nucleo/fuentes.ts';
import {companeros} from '@/nucleo/pasar.ts';
import {esEncargo} from '@/nucleo/reglas.ts';
import {Enfoque} from './enfoque.tsx';
import {Marcar} from './marcar.tsx';

export const metadata: Metadata = {title: 'Mi turno'};
export const viewport: Viewport = {themeColor: '#ffffff'};

/** Hasta dónde se mira para decir cuál es el próximo evento. */
const PROXIMOS_DIAS = 60;
const corto = (nombre: string | null | undefined) => nombre?.split(' ')[0] ?? null;
/** Quién del equipo la pidió y la está esperando. Una rutina o algo que puso Torre no lo espera nadie. */
const quienPide = (x: {clase: string; pide: string; origen: string | null}) => (esEncargo(x) && !x.origen && x.pide !== 'Torre' ? corto(x.pide) : null);
/** Para qué es: el evento, o quién lo pidió si es una orden suelta. */
const paraQue = (x: {clase: string; operacion: string; pide: string}) => (!esEncargo(x) ? x.operacion : x.pide === 'Rutina' ? 'Rutina de hoy' : `Lo pide ${x.pide}`);

export default async function Turno() {
  const ctx = await requerir('empleado');
  const e = await empresaActual();
  const zona = e.zonaHoraria;
  const hoy = fechaLocal(ctx.ahora, zona);
  const [t, avisos, {areas}, pedidos, fuentes, siempre, eventos] = await Promise.all([
    miTurno(ctx), avisosDe(ctx), catalogo(ctx), misPedidos(ctx), fuentesDe(ctx), loQueMasPide(ctx), agenda(ctx, ctx.ahora, aUtc(sumarDias(hoy, PROXIMOS_DIAS), '00:00', zona)!),
  ]);
  const hora = (d: Date) => cuando(d, ctx.ahora, zona);
  /** Hoy basta con la hora. */
  const plazo = (d: Date) => (fechaLocal(d, zona) === hoy ? `las ${horaLocal(d, zona)}` : hora(d));
  const yo = ctx.actor.id;
  const pueden = await companeros(ctx, t.activas.map((x) => x.t.areaId));
  const deja = t.activas.filter((x) => x.t.tomadaPor === yo && x.t.estado !== 'bloqueada' && pasaAlRelevo(x.t, ctx.ahora)).map((x) => ({id: x.t.id, titulo: x.t.titulo, plazo: hora(x.t.venceEn)}));
  const evento = (x: EventoDelEquipo, deHoy: boolean) => ({id: x.id, titulo: x.titulo, cuando: deHoy ? horaLocal(x.inicio, zona) : hora(x.inicio), lugar: x.lugares.join(' y '), confirmado: x.confirmado});
  const esHoy = (x: EventoDelEquipo) => fechaLocal(x.inicio, zona) <= hoy;
  const proximo = eventos.find((x) => !esHoy(x));
  return (
    <div className="flex min-h-dvh flex-col">
      <Vivo segundos={3} />
      <Enfoque
        cabecera={(
          <div className="flex flex-wrap items-center gap-0.5">
            <Avatar nombre={ctx.actor.nombre} className="mr-2.5 size-10 text-sm" />
            <div className="min-w-0 flex-1 leading-tight">
              <p className="truncate font-medium">{corto(ctx.actor.nombre)}</p>
              <p className="mt-0.5 truncate text-[0.8125rem]">{[t.enTurno ? 'En turno' : 'Fuera de turno', ...t.areas.map((a) => a.nombre)].join(', ')}</p>
            </div>
            <Marcar enTurno={t.enTurno} deja={deja} />
            <Link href="/turno/eventos" aria-label="Eventos" className="boton boton-icono"><CalendarBlankIcon size={20} aria-hidden /></Link>
            <Campana avisos={avisos} empleado />
          </div>
        )}
        situacion={{nombre: corto(ctx.actor.nombre)!, saludo: saludo(ctx.ahora, zona), enTurno: t.enTurno, sinArea: !t.areas.length, hechas: t.hechas}} zona={zona} ahora={ctx.ahora}
        otras={loMioEnOtras(fuentes, yo!)} areas={areas.map(({id, clave, nombre}) => ({id, clave, nombre}))} siempre={siempre} recien={avisos.find((a) => a.releva)?.titulo.concat('. Ya no tienes que ir.') ?? null}
        eventos={{hoy: eventos.filter(esHoy).map((x) => evento(x, true)), proximo: proximo ? evento(proximo, false) : null}}
        pedidos={pedidos.map((p) => ({
          id: p.id, titulo: p.titulo, plazo: plazo(p.venceEn), abierto: !['verificada', 'cancelada'].includes(p.estado), va: comoVa(p, ctx.ahora, zona), pasos: p.pasos.map((x) => ({hora: horaLocal(x.en, zona), texto: loQuePaso(x, zona)})).reverse(),
        })).reverse()}
        tareas={t.activas.map((x) => {
          const preguntaron = x.t.tomadaPor === yo && !x.t.tomadaEn;
          const pregunta = x.t.tomadaPor === yo && x.t.tomadaEn !== null && !respondida(x.t);
          return {
            id: x.t.id, titulo: x.t.titulo, detalle: x.t.detalle, evento: paraQue(x), orden: esEncargo(x) ? null : `/orden/${x.t.operacionId}?de=turno`, empieza: esEncargo(x) ? '' : hora(x.inicio), plazo: plazo(x.t.venceEn), venceEn: x.t.venceEn, areaClave: x.areaClave,
            vencida: ctx.ahora > x.t.venceEn, margenCorto: x.t.margenCorto && !esEncargo(x), evidencia: x.t.evidencia, requerida: x.t.cantidadRequerida, unidad: x.t.unidad,
            contada: x.t.cantidadContada, bloqueo: x.bloqueo, sinQuien: x.sinQuien === true, nota: x.t.nota, cambio: x.t.cambio,
            grupo: `${x.t.operacionId}:${x.t.areaId}`, area: x.area, puntos: x.t.puntos, relevo: x.t.relevo, devuelta: x.t.estado === 'reconfirmar' && !x.t.cambio && x.t.reclamos === 0,
            tomadaPor: x.tomo, confirmada: x.t.tomadaEn !== null, esMia: x.mia, deOtro: x.deOtro, preguntando: x.mia && x.t.tomadaPor !== yo ? corto(x.tomo) : null, promete: x.t.prometeEn && x.t.prometeEn > ctx.ahora ? horaLocal(x.t.prometeEn, zona) : null,
            pide: quienPide(x), encargo: preguntaron && x.encargoJefe ? corto(x.encargo) : null, viene: x.viene && {...x.viene, quien: corto(x.viene.quien)!}, pregunta, esperaMi: preguntaron || pregunta,
            pueden: (pueden.get(x.t.areaId) ?? []).filter((p) => !x.t.noPueden.includes(p.id) && !(esEncargo(x) && p.id === x.creadoPor)),
            ayuda: x.atiende ? `${corto(x.atiende)} lo está viendo` : x.avisadoEn ? `Gerencia lo sabe ${ctx.ahora.getTime() - x.avisadoEn.getTime() < 60_000 ? 'desde ahora' : `desde ${faltan(x.avisadoEn, ctx.ahora)}`}` : null,
          };
        })}
        luego={[...t.proximas].sort((a, b) => a.t.activaEn.getTime() - b.t.activaEn.getTime()).map((x) => ({id: x.t.id, titulo: x.t.titulo, evento: paraQue(x), orden: esEncargo(x) ? null : `/orden/${x.t.operacionId}?de=turno`, hora: hora(x.t.activaEn), esHoy: fechaLocal(x.t.activaEn, zona) === hoy, areaClave: x.areaClave}))}
      />
    </div>
  );
}
