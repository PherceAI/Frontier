import type {Metadata} from 'next';
import {notFound} from 'next/navigation';
import {IconoArea} from '@/componentes/area.tsx';
import {Refrescar} from '@/componentes/refrescar.tsx';
import {Avance, Marca} from '@/componentes/ui.tsx';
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

  const historial = (
    <>
      <h2 className="text-lg">Historial</h2>
      <ol className="mt-5 text-sm">
        {x.historial.map((h, i) => (
          <li key={h.id} className="relative pb-5 pl-6 last:pb-0">
            {i < x.historial.length - 1 && <span className="absolute top-3 bottom-0 left-[3.5px] w-px translate-y-1 bg-linea-2" aria-hidden />}
            <span className={`absolute top-[0.4375rem] left-0 size-2 rounded-full ${i ? 'bg-[#bac6df]' : 'bg-azul'}`} aria-hidden />
            <p><span className="font-medium">{h.actorNombre}</span> {hecho(h.accion, h.detalle)}.</p>
            <p className="mt-0.5 text-tinta-2 first-letter:uppercase">{hora(h.en)}</p>
          </li>
        ))}
      </ol>
    </>
  );
  const dato = (nombre: string, valor: React.ReactNode) => <div><dt className="text-sm text-tinta-2">{nombre}</dt><dd className="mt-0.5 font-medium">{valor}</dd></div>;

  return (
    <>
      <Refrescar segundos={30} />
      <div className="mb-6">
        <div className="mb-3">{abierta || !viva ? <Marca nivel={null} texto={ESTADO_OPERACION[vencida ? 'expirada' : op.estado]} /> : <Marca nivel={nivelOperacion(x.tareas.map((t) => t.nivel))} />}</div>
        <h1 className="max-w-[24ch] text-[2rem] leading-[1.1] tracking-[-0.035em] sm:text-[2.5rem]">{op.titulo}</h1>
        <p className="mt-2 text-tinta-2">{op.cliente}{op.contacto ? `, ${op.contacto}` : ''}. Expediente {String(op.numero).padStart(4, '0')}, versión {op.versionActual}</p>
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_23rem]">
        <div className="min-w-0 space-y-6">
          <section className="hoja p-5 sm:p-7">
            <dl className="grid grid-cols-2 gap-x-6 gap-y-5 md:grid-cols-4">
              {dato('Cuándo', <><span className="block first-letter:uppercase">{dia(op.inicio, ctx.ahora, zona)}</span>{horario(op.inicio, op.fin, zona)}</>)}
              {dato(x.recursos.length > 1 ? e.vocabulario.recursos : e.vocabulario.recurso, x.recursos.join(' y '))}
              {dato(e.vocabulario.cantidad, op.cantidad)}
              {dato(e.vocabulario.montaje, datos.montaje ?? 'Por definir')}
            </dl>
            {datos.items.length > 0 && (
              <ul className="mt-6 flex flex-wrap gap-2 border-t border-linea pt-6" aria-label="Incluye">
                {datos.items.map((i, n) => <li key={n} className="pastilla h-auto min-h-8 bg-azul-suave py-1 text-azul-2 whitespace-normal">{i.cantidad > 1 ? `${i.cantidad} × ${i.descripcion}` : i.descripcion}</li>)}
              </ul>
            )}
            {datos.notas && <p className="mt-4 max-w-[70ch] whitespace-pre-line text-tinta-2">{datos.notas}</p>}
          </section>

          <section>
            <h2 className="mt-9 mb-4 text-xl">Tareas</h2>
            {areas.length ? (
              <div className="space-y-3">
                {areas.map((area) => {
                  const suyas = x.tareas.filter((t) => t.area === area);
                  const vivas = suyas.filter((t) => t.estado !== 'cancelada');
                  return (
                    <div key={area} className="hoja px-5 sm:px-6">
                      <div className="flex items-center justify-between gap-4 pt-5 pb-3">
                        <h3 className="flex min-w-0 items-center gap-3 text-base"><IconoArea clave={suyas[0].areaClave} /> {area}</h3>
                        <div className="w-24 shrink-0">{vivas.length > 0 && <Avance hechas={vivas.filter((t) => t.estado === 'verificada').length} total={vivas.length} />}</div>
                      </div>
                      <ul className="divide-y divide-linea border-t border-linea">
                        {suyas.map((t) => (
                          <li key={t.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3.5">
                            <div className="min-w-0 flex-1 basis-56">
                              <p className="font-medium">{t.titulo}{t.cantidadRequerida ? <span className="ml-1.5 font-normal text-tinta-2">{t.cantidadContada ?? 0} de {t.cantidadRequerida}</span> : ''}</p>
                              <p className="text-sm text-tinta-2">
                                {t.cerro ? `${t.cerro}, ${hora(t.cerradaEn!)}` : t.activaEn > ctx.ahora ? `Se activa ${hora(t.activaEn)}` : `${t.venceEn < ctx.ahora ? 'Venció' : 'Hasta'} ${hora(t.venceEn)}`}
                              </p>
                              {t.bloqueo && <p className="text-sm font-medium text-naranja-tinta">{t.bloqueo}</p>}
                              {t.nota && <p className="text-sm">Gerencia: {t.nota}</p>}
                              {t.fotos.map((f) => (
                                <a key={f} href={`/api/evidencias/${f}`} target="_blank" rel="noreferrer" className="mt-2 inline-block">
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img src={`/api/evidencias/${f}`} alt={`Evidencia de ${t.titulo}`} className="h-28 rounded-xl border border-linea object-cover" loading="lazy" />
                                </a>
                              ))}
                            </div>
                            {t.estado === 'cancelada' || (t.nivel === 'verde' && t.estado !== 'verificada')
                              ? <Marca nivel={null} texto={t.estado === 'cancelada' ? 'Cancelada' : 'Programada'} />
                              : <Marca nivel={t.nivel} texto={t.nivel !== 'verde' && t.estado === 'pendiente' && t.venceEn < ctx.ahora ? 'Vencida' : ESTADO_TAREA[t.estado]} />}
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })}
              </div>
            ) : <div className="hoja px-6 py-8 text-center text-tinta-2">Se crean solas al confirmar.</div>}
          </section>
        </div>

        <div className="order-first grid gap-6 xl:order-none">
          <section className="hoja p-5 sm:p-6">
            <div className="flex items-baseline justify-between gap-4"><h2 className="text-lg">Pago</h2><span className="text-sm text-tinta-2">de {dinero(op.totalCentavos)}</span></div>
            <p className="mt-3 text-[2rem] leading-none font-semibold tracking-[-0.04em]">{dinero(x.pagadoCentavos)}</p>
            <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-[#e0e7f5]" aria-hidden><div className={`h-full rounded-full ${x.pagadoCentavos >= op.totalCentavos ? 'bg-verde' : 'bg-azul'}`} style={{width: `${op.totalCentavos ? Math.min(100, (x.pagadoCentavos / op.totalCentavos) * 100) : 0}%`}} /></div>
            {abierta && (
              <div className="mt-5 rounded-2xl bg-amarillo-suave px-4 py-3.5 text-sm text-amarillo-tinta">
                <p className="font-semibold">{falta > 0 ? `Faltan ${dinero(falta)} para confirmar` : 'Registra un pago o pide una excepción'}</p>
                <p className="mt-0.5">{vencida ? 'La reserva venció. Si el espacio sigue libre, se reactiva al registrar el pago.' : `Apartado hasta ${hora(op.expiraEn!)} (${faltan(op.expiraEn!, ctx.ahora)}).`}</p>
              </div>
            )}
            {pendiente && (
              <div className="mt-3 rounded-2xl bg-suave px-4 py-3.5 text-sm">
                <p className="font-semibold">Excepción pedida</p>
                <p className="mt-0.5">{pendiente.motivo}</p>
                {aprueba ? <ResolverAqui id={pendiente.id} /> : <p className="mt-1 text-tinta-2">Esperando la decisión del dueño.</p>}
              </div>
            )}
            {x.excepcion?.estado === 'rechazada' && abierta && <p className="mt-3 text-sm"><b>La excepción fue rechazada.</b> {x.excepcion.nota}</p>}
            {op.confirmadaVia === 'excepcion' && <p className="mt-4 text-sm text-tinta-2"><span className="font-medium text-tinta">Confirmado por excepción.</span> {x.excepcion?.motivo}</p>}
            {viva && <AccionesExpediente id={id} saldo={x.pagadoCentavos < op.totalCentavos} puedeExcepcion={abierta && !pendiente} puedeCancelar />}
          </section>

          <section className="hoja hidden p-6 xl:block">{historial}</section>
        </div>
        <section className="hoja p-5 xl:hidden">{historial}</section>
      </div>
    </>
  );
}
