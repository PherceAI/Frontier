import type {Metadata} from 'next';
import {notFound, redirect} from 'next/navigation';
import Link from 'next/link';
import {IconoArea, tono} from '@/componentes/area.tsx';
import {Cuenta} from '@/componentes/cuenta.tsx';
import {PencilSimpleIcon} from '@/componentes/iconos.ts';
import {Refrescar} from '@/componentes/refrescar.tsx';
import {Estado} from '@/componentes/estado.tsx';
import {Luces, luzDe} from '@/componentes/luces.tsx';
import {BotonEncargar, Revisar} from '@/componentes/mando/encargar.tsx';
import {Etapas} from '@/componentes/mando/etapas.tsx';
import {Barra} from '@/componentes/medidor.tsx';
import {Protagonista, Tablero} from '@/componentes/tablero.tsx';
import {Marca} from '@/componentes/ui.tsx';
import {empresaActual, requerir} from '@/lib/auth/cookies.ts';
import {dinero} from '@/lib/dinero.ts';
import {cuando, dia, faltan, horario, variosDias} from '@/lib/fechas.ts';
import {ESTADO_OPERACION, ESTADO_TAREA, hecho, quienLleva} from '@/lib/textos.ts';
import {anticipoDe} from '@/nucleo/confirmacion.ts';
import {expediente, gente} from '@/nucleo/consultas.ts';
import {ErrorNucleo} from '@/nucleo/ctx.ts';
import {etapaDe} from '@/nucleo/etapas.ts';
import {esEncargo} from '@/nucleo/reglas.ts';
import {nivelOperacion} from '@/nucleo/semaforo.ts';
import {AccionesExpediente, ResolverAqui} from './acciones-expediente.tsx';

export const metadata: Metadata = {title: 'Expediente'};

export default async function Expediente({params}: {params: Promise<{id: string}>}) {
  const {id} = await params;
  const ctx = await requerir('gerencia', 'dueno');
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [e, personas, x] = await Promise.all([empresaActual(), gente(ctx), expediente(ctx, id).catch((err) => { if (err instanceof ErrorNucleo) return null; throw err; })]);
  if (!x) notFound();
  const {op, datos} = x;
  // Un aviso puede llevar a una orden suelta: esas viven en su propia lista.
  if (esEncargo(op)) redirect(`/panel/ordenes?ver=${id}`);
  const zona = e.zonaHoraria;
  const hora = (d: Date) => cuando(d, ctx.ahora, zona);
  const abierta = op.estado === 'tentativa' || op.estado === 'expirada';
  const viva = op.estado !== 'cancelada' && op.estado !== 'cerrada';
  const falta = anticipoDe(op.totalCentavos, x.politicas.anticipoPct) - x.pagadoCentavos;
  const vencida = op.estado === 'expirada' || (op.estado === 'tentativa' && op.expiraEn! <= ctx.ahora);
  const pendiente = x.excepcion?.estado === 'pendiente' ? x.excepcion : null;
  const aprueba = x.politicas.aprobadores.some((p) => p === ctx.actor.perfil);
  const cambiable = (op.estado === 'tentativa' && !vencida) || (op.estado === 'confirmada' && op.inicio > ctx.ahora);
  const vivas = x.tareas.filter((t) => t.estado !== 'cancelada');
  const areas = [...new Set(x.tareas.map((t) => t.area))];

  const historial = (
    <>
      <h2 className="text-[0.9375rem]">Historial</h2>
      <ol className="mt-4 text-[0.8125rem]">
        {x.historial.map((h, i) => (
          <li key={h.id} className="relative pb-5 pl-5 last:pb-0">
            {i < x.historial.length - 1 && <span className="absolute top-3 bottom-0 left-[2.5px] w-px translate-y-1 bg-linea-2" aria-hidden />}
            <span className={`absolute top-[0.4375rem] left-0 size-1.5 rounded-full ${i ? 'bg-apagado' : 'bg-marca'}`} aria-hidden />
            <p><span className="font-medium">{h.actorNombre}</span> {hecho(h.accion, h.detalle)}.</p>
            <p className="mt-0.5 text-tinta-2 first-letter:uppercase">{hora(h.en)}</p>
          </li>
        ))}
      </ol>
    </>
  );
  const dato = (nombre: string, valor: React.ReactNode) => <div><dt className="text-[0.8125rem] text-tinta-2">{nombre}</dt><dd className="mt-0.5 font-medium">{valor}</dd></div>;

  return (
    <>
      <Refrescar segundos={30} />
      <Protagonista className="p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <h1 className="text-[1.625rem] font-medium tracking-[-0.03em]">{op.titulo}</h1>
              {abierta || !viva ? <Marca nivel={null} texto={ESTADO_OPERACION[vencida ? 'expirada' : op.estado]} /> : <Marca nivel={nivelOperacion(x.tareas.map((t) => t.nivel))} />}
            </div>
            <p className="mt-1 text-tinta-2">{op.cliente}{op.contacto ? `, ${op.contacto}` : ''}. Expediente {String(op.numero).padStart(4, '0')}, versión {op.versionActual}</p>
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            {viva && op.inicio > ctx.ahora && <p className="text-tinta-2">Empieza en <Cuenta hasta={op.inicio} ahora={ctx.ahora} className="ml-1 text-2xl tracking-[-0.02em] text-tinta" /></p>}
            {cambiable && <Link href={`/panel/eventos/${id}/cambiar`} className="boton boton-2"><PencilSimpleIcon size={16} aria-hidden /> Cambiar</Link>}
          </div>
        </div>
        {viva && !vencida && <div className="mt-6"><Etapas v={{...etapaDe({...op, pagadoCentavos: x.pagadoCentavos, luces: vivas}, ctx.ahora), luces: vivas}} /></div>}
      </Protagonista>
      <Tablero className="mt-4">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 p-5 md:grid-cols-4">
          {variosDias(op.inicio, op.fin) ? <>{dato('Llegan', <span className="inline-block first-letter:uppercase">{hora(op.inicio)}</span>)}{dato('Se van', <span className="inline-block first-letter:uppercase">{hora(op.fin)}</span>)}</>
            : dato('Cuándo', <><span className="block first-letter:uppercase">{dia(op.inicio, ctx.ahora, zona)}</span>{horario(op.inicio, op.fin, zona)}</>)}
          {x.recursos.length > 0 && dato(x.recursos.length > 1 ? e.vocabulario.recursos : e.vocabulario.recurso, x.recursos.join(' y '))}
          {dato(e.vocabulario.cantidad, op.cantidad)}
          {(datos.montaje || x.recursos.length > 0) && dato(e.vocabulario.montaje, datos.montaje ?? 'Por definir')}
        </dl>
        {datos.items.length > 0 && <ul className="flex flex-wrap gap-1.5 border-t border-linea p-4 px-5" aria-label="Incluye">{datos.items.map((i, n) => <li key={n} className="pastilla h-auto min-h-7 bg-marca-suave py-0.5 whitespace-normal text-marca-2">{i.cantidad > 1 ? `${i.cantidad} × ${i.descripcion}` : i.descripcion}</li>)}</ul>}
        {datos.notas && <p className="border-t border-linea px-5 py-4 whitespace-pre-line text-tinta-2 sm:px-5">{datos.notas}</p>}
      </Tablero>

      <div className="mt-5 grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="min-w-0 space-y-6">
          <section>
            <h2 className="mb-3 text-base">Tareas</h2>
            {areas.length ? (
              <div className="grid gap-3">
                {areas.map((area) => {
                  const suyas = x.tareas.filter((t) => t.area === area);
                  const vivas = suyas.filter((t) => t.estado !== 'cancelada');
                  return (
                    <div key={area} style={tono(suyas[0].areaClave)} className="tono hoja px-5">
                      <div className="flex items-center justify-between gap-4 py-3.5">
                        <h3 className="flex min-w-0 items-center gap-2.5 text-[0.9375rem]"><IconoArea clave={suyas[0].areaClave} className="size-8" tamano={17} /> {area}</h3>
                        <Luces className="focos-grandes shrink-0" luces={vivas.map((t) => ({...t, trabada: t.estado === 'bloqueada' || ctx.ahora > t.venceEn}))} />
                      </div>
                      <ul className="divide-y divide-linea border-t border-linea">
                        {suyas.map((t) => (
                          <li key={t.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 py-3">
                            {t.estado !== 'cancelada' && <Estado luz={luzDe({...t, trabada: t.estado === 'bloqueada' || ctx.ahora > t.venceEn})} />}
                            <div className="min-w-0 flex-1 basis-44">
                              <p className="font-medium">{t.titulo}{t.cantidadRequerida ? <span className="ml-1.5 font-normal text-tinta-2">{t.cantidadContada ?? 0} de {t.cantidadRequerida}</span> : ''}</p>
                              <p className="text-[0.8125rem] text-tinta-2">
                                {t.cerro ? `${t.cerro}, ${hora(t.cerradaEn!)}` : t.activaEn > ctx.ahora ? `Se activa ${hora(t.activaEn)}` : `${t.venceEn < ctx.ahora ? 'Venció' : 'Hasta'} ${hora(t.venceEn)}`}
                              </p>
                              {t.reviso && <p className="text-[0.8125rem] text-tinta-2">Foto revisada por {t.reviso}</p>}
                              {!t.cerro && t.estado !== 'cancelada' && t.estado !== 'bloqueada' && (t.activaEn <= ctx.ahora || t.quien) && <p className={`text-[0.8125rem] ${t.callada ? 'font-medium text-amarillo-tinta' : 'text-tinta-2'}`}>{quienLleva(t, ctx.ahora)}</p>}
                              {t.bloqueo && <p className="text-sm font-medium text-naranja-tinta">{t.bloqueo}{t.atendida ? '. Gerencia lo está viendo' : ''}</p>}
                              {t.relevo && <p className="text-sm">{t.relevo}</p>}
                              {t.cambio && <p className="text-sm font-medium text-amarillo-tinta">{t.cambio}</p>}
                              {t.nota && <p className="text-sm">Gerencia: {t.nota}</p>}
                              {t.fotos.map((f) => (
                                <a key={f} href={`/api/evidencias/${f}`} target="_blank" rel="noreferrer" className="mt-2 inline-block">
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img src={`/api/evidencias/${f}`} alt={`Evidencia de ${t.titulo}`} className="h-28 rounded-xl border border-linea object-cover" loading="lazy" />
                                </a>
                              ))}
                              {viva && t.estado === 'verificada' && <Revisar id={t.id} titulo={t.titulo} fotos={[]} pendiente={t.porRevisar} />}
                              {viva && !['verificada', 'cancelada', 'bloqueada'].includes(t.estado) && <BotonEncargar ids={[t.id]} area={t.areaClave} gente={personas} actual={t.quien} />}
                            </div>
                            {t.estado === 'cancelada' || (t.nivel === 'verde' && t.estado !== 'verificada')
                              ? <Marca nivel={null} texto={t.estado === 'cancelada' ? 'Cancelada' : 'Programada'} />
                              : <Marca nivel={t.porRevisar ? 'amarillo' : t.nivel} texto={t.porRevisar ? 'Falta mirar la foto' : t.nivel !== 'verde' && t.estado !== 'bloqueada' && t.venceEn < ctx.ahora ? 'Atrasada' : t.callada ? 'Sin respuesta' : ESTADO_TAREA[t.estado]} />}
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

        <div className="order-first grid gap-5 xl:order-none">
          <section className="hoja p-5">
            <div className="flex items-baseline justify-between gap-4"><h2 className="text-[0.9375rem]">Pago</h2><span className="text-sm text-tinta-2">de {dinero(op.totalCentavos)}</span></div>
            <p className="mt-2 text-[1.75rem] leading-none font-medium tracking-[-0.03em]">{dinero(x.pagadoCentavos)}</p>
            <Barra parte={op.totalCentavos ? x.pagadoCentavos / op.totalCentavos : 0} className="mt-3 h-3" />
            {abierta && (
              <div className="mt-3 rounded-2xl bg-amarillo-suave px-3 py-2.5 text-[0.8125rem] text-amarillo-tinta">
                <p className="font-semibold">{!op.totalCentavos ? 'Falta el valor total' : falta > 0 ? `Faltan ${dinero(falta)} para confirmar` : 'Registra un pago o pide una excepción'}</p>
                {!op.totalCentavos && cambiable && <p className="mt-0.5"><Link href={`/panel/eventos/${id}/cambiar`} className="underline underline-offset-2">Ponlo en la reserva</Link> para poder registrar pagos.</p>}
                <p className="mt-0.5">{vencida ? 'La reserva venció. Si el espacio sigue libre, se reactiva al registrar el pago.' : `Apartado hasta ${hora(op.expiraEn!)} (${faltan(op.expiraEn!, ctx.ahora)}).`}</p>
              </div>
            )}
            {pendiente && (
              <div className="mt-3 rounded-2xl bg-suave px-3 py-2.5 text-[0.8125rem]">
                <p className="font-semibold">Excepción pedida</p>
                <p className="mt-0.5">{pendiente.motivo}</p>
                {aprueba ? <ResolverAqui id={pendiente.id} /> : <p className="mt-1 text-tinta-2">Esperando la decisión del dueño.</p>}
              </div>
            )}
            {x.excepcion?.estado === 'rechazada' && abierta && <p className="mt-3 text-sm"><b>La excepción fue rechazada.</b> {x.excepcion.nota}</p>}
            {op.confirmadaVia === 'excepcion' && <p className="mt-4 text-sm text-tinta-2"><span className="font-medium text-tinta">Confirmado por excepción.</span> {x.excepcion?.motivo}</p>}
            {viva && <AccionesExpediente id={id} saldo={x.pagadoCentavos < op.totalCentavos} puedeExcepcion={abierta && !pendiente} puedeCancelar />}
          </section>

          <section className="hoja hidden p-5 xl:block">{historial}</section>
        </div>
        <section className="hoja p-5 xl:hidden">{historial}</section>
      </div>
    </>
  );
}
