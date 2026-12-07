import type {Metadata} from 'next';
import {notFound} from 'next/navigation';
import {Refrescar} from '@/componentes/refrescar.tsx';
import {Marca} from '@/componentes/ui.tsx';
import {empresaActual, requerir} from '@/lib/auth/cookies.ts';
import {dinero} from '@/lib/dinero.ts';
import {cuando, dia, faltan, horario} from '@/lib/fechas.ts';
import {ESTADO_OPERACION, ESTADO_TAREA, hecho} from '@/lib/textos.ts';
import {anticipoDe} from '@/nucleo/confirmacion.ts';
import {expediente} from '@/nucleo/consultas.ts';
import {ErrorNucleo} from '@/nucleo/ctx.ts';
import {nivelOperacion} from '@/nucleo/semaforo.ts';
import {AccionesExpediente, ResolverAqui} from './acciones-expediente.tsx';

export const metadata: Metadata = {title: 'Expediente'};

export default async function Expediente({params}: {params: Promise<{id: string}>}) {
  const {id} = await params;
  const ctx = await requerir('gerencia', 'dueno');
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [e, x] = await Promise.all([empresaActual(), expediente(ctx, id).catch((err) => { if (err instanceof ErrorNucleo) return null; throw err; })]);
  if (!x) notFound();
  const {op, datos} = x;
  const zona = e.zonaHoraria;
  const hora = (d: Date) => cuando(d, ctx.ahora, zona);
  const abierta = op.estado === 'tentativa' || op.estado === 'expirada';
  const viva = op.estado !== 'cancelada' && op.estado !== 'cerrada';
  const falta = anticipoDe(op.totalCentavos, x.politicas.anticipoPct) - x.pagadoCentavos;
  const vencida = op.estado === 'expirada' || (op.estado === 'tentativa' && op.expiraEn! <= ctx.ahora);
  const pendiente = x.excepcion?.estado === 'pendiente' ? x.excepcion : null;
  const aprueba = x.politicas.aprobadores.some((p) => p === ctx.actor.perfil);
  const areas = [...new Set(x.tareas.map((t) => t.area))];

  return (
    <>
      <Refrescar segundos={30} />
      <div className="hoja p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl">{op.titulo}</h1>
            <p className="mt-1 text-tinta-2">Expediente {String(op.numero).padStart(4, '0')}, versión {op.versionActual}. {op.cliente}{op.contacto ? `, ${op.contacto}` : ''}</p>
          </div>
          {abierta || !viva ? <span className="rounded bg-[#dfe6ed] px-2 py-0.5 text-sm font-bold">{ESTADO_OPERACION[vencida ? 'expirada' : op.estado]}</span> : <Marca nivel={nivelOperacion(x.tareas.map((t) => t.nivel))} />}
        </div>
        <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-linea pt-5 md:grid-cols-5">
          <div><dt className="text-sm text-tinta-2">Cuándo</dt><dd className="font-bold first-letter:uppercase">{dia(op.inicio, ctx.ahora, zona)}, {horario(op.inicio, op.fin, zona)}</dd></div>
          <div><dt className="text-sm text-tinta-2">{x.recursos.length > 1 ? e.vocabulario.recursos : e.vocabulario.recurso}</dt><dd className="font-bold">{x.recursos.join(' y ')}</dd></div>
          <div><dt className="text-sm text-tinta-2">{e.vocabulario.cantidad}</dt><dd className="font-bold">{op.cantidad}</dd></div>
          <div><dt className="text-sm text-tinta-2">{e.vocabulario.montaje}</dt><dd className="font-bold">{datos.montaje ?? 'Por definir'}</dd></div>
          <div><dt className="text-sm text-tinta-2">Pagado</dt><dd className="font-bold">{dinero(x.pagadoCentavos)} de {dinero(op.totalCentavos)}</dd></div>
        </dl>
        {datos.items.length > 0 && <p className="mt-4"><b>Incluye:</b> {datos.items.map((i) => (i.cantidad > 1 ? `${i.cantidad} × ${i.descripcion}` : i.descripcion)).join(', ')}.</p>}
        {datos.notas && <p className="mt-2 max-w-[70ch] whitespace-pre-line"><b>Notas:</b> {datos.notas}</p>}

        {abierta && (
          <div className="mt-5 rounded-md bg-amarillo-suave px-4 py-3 text-amarillo-tinta">
            <p className="font-bold">{falta > 0 ? `Faltan ${dinero(falta)} del anticipo para confirmar` : 'Registra un pago o pide una excepción para confirmar'}</p>
            <p>{vencida ? 'La reserva venció. Si el espacio sigue libre, se reactiva al registrar el pago.' : `El espacio está apartado hasta ${hora(op.expiraEn!)} (${faltan(op.expiraEn!, ctx.ahora)}).`}</p>
          </div>
        )}
        {pendiente && (
          <div className="mt-3 rounded-md border border-linea px-4 py-3">
            <p><b>Excepción pedida:</b> {pendiente.motivo}</p>
            {aprueba ? <ResolverAqui id={pendiente.id} /> : <p className="text-sm text-tinta-2">Esperando la decisión del dueño.</p>}
          </div>
        )}
        {x.excepcion?.estado === 'rechazada' && abierta && <p className="mt-3"><b>La excepción fue rechazada.</b> {x.excepcion.nota}</p>}
        {op.confirmadaVia === 'excepcion' && <p className="mt-4"><b>Confirmado por excepción:</b> {x.excepcion?.motivo}</p>}
        {viva && <AccionesExpediente id={id} saldo={x.pagadoCentavos < op.totalCentavos} puedeExcepcion={abierta && !pendiente} puedeCancelar />}
      </div>

      <div className="mt-8 grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <section>
          <h2 className="mb-3 text-xl">Tareas</h2>
          {areas.length ? areas.map((area) => (
            <div key={area} className="hoja mb-3">
              <h3 className="px-5 pt-4 pb-2">{area}</h3>
              <ul className="divide-y divide-linea">
                {x.tareas.filter((t) => t.area === area).map((t) => (
                  <li key={t.id} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-5 py-3">
                    <div className="min-w-0 flex-1 basis-60">
                      <p className="font-bold">{t.titulo}{t.cantidadRequerida ? ` (${t.cantidadContada ?? 0} de ${t.cantidadRequerida})` : ''}</p>
                      <p className="text-sm text-tinta-2">
                        {t.cerro ? `${t.cerro}, ${hora(t.cerradaEn!)}` : t.activaEn > ctx.ahora ? `Se activa ${hora(t.activaEn)}` : `${t.venceEn < ctx.ahora ? 'Venció' : 'Hasta'} ${hora(t.venceEn)}`}
                      </p>
                      {t.bloqueo && <p className="text-sm font-bold text-naranja-tinta">{t.bloqueo}</p>}
                      {t.nota && <p className="text-sm">Gerencia: {t.nota}</p>}
                      {t.fotos.map((f) => (
                        <a key={f} href={`/api/evidencias/${f}`} target="_blank" rel="noreferrer" className="mt-2 inline-block">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={`/api/evidencias/${f}`} alt={`Evidencia de ${t.titulo}`} className="h-24 rounded border border-linea object-cover" loading="lazy" />
                        </a>
                      ))}
                    </div>
                    {t.estado === 'cancelada' || (t.nivel === 'verde' && t.estado !== 'verificada')
                      ? <span className="rounded bg-[#eef2f6] px-2 py-0.5 text-sm text-tinta-2">{t.estado === 'cancelada' ? 'Cancelada' : 'Programada'}</span>
                      : <Marca nivel={t.nivel} texto={t.nivel !== 'verde' && t.estado === 'pendiente' && t.venceEn < ctx.ahora ? 'Vencida' : ESTADO_TAREA[t.estado]} />}
                  </li>
                ))}
              </ul>
            </div>
          )) : <p className="text-tinta-2">Se crean solas al confirmar.</p>}
        </section>
        <section>
          <h2 className="mb-3 text-xl">Historial</h2>
          <ol className="space-y-3 text-sm">
            {x.historial.map((h) => (
              <li key={h.id}>
                <p><b>{h.actorNombre}</b> {hecho(h.accion, h.detalle)}.</p>
                <p className="text-tinta-2 first-letter:uppercase">{hora(h.en)}</p>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </>
  );
}
