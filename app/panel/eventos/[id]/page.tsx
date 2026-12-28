import type {Metadata} from 'next';
import {notFound, redirect} from 'next/navigation';
import Link from 'next/link';
import {IconoArea} from '@/componentes/area.tsx';
import {CaretDownIcon, FileTextIcon, PencilSimpleIcon} from '@/componentes/iconos.ts';
import {Refrescar} from '@/componentes/refrescar.tsx';
import {Estado} from '@/componentes/estado.tsx';
import {Luces, luzDe} from '@/componentes/luces.tsx';
import {BotonEncargar, Revisar} from '@/componentes/mando/encargar.tsx';
import {Etapas} from '@/componentes/mando/etapas.tsx';
import {Barra} from '@/componentes/medidor.tsx';
import {Marca} from '@/componentes/ui.tsx';
import {empresaActual, requerir} from '@/lib/auth/cookies.ts';
import {rutaDeCliente} from '@/lib/auth/enlace-cliente.ts';
import {anticipoDe, cuantoDe, valorDe} from '@/lib/cotizar.ts';
import {dinero} from '@/lib/dinero.ts';
import {estadoDe, sigueDe} from '@/lib/evento.ts';
import {cuando, fechaLarga, horario, variosDias} from '@/lib/fechas.ts';
import {cuantosSon, numeroDe} from '@/lib/orden.ts';
import {ESTADO_TAREA, hecho, quienLleva} from '@/lib/textos.ts';
import {directorio} from '@/nucleo/avisos.ts';
import {expediente, gente} from '@/nucleo/consultas.ts';
import {ErrorNucleo} from '@/nucleo/ctx.ts';
import {etapaDe} from '@/nucleo/etapas.ts';
import {esEncargo} from '@/nucleo/reglas.ts';
import {AnularPago, CancelarEvento, EnviarCotizacion, PedirExcepcion, RegistrarPago, ResolverAqui, Responsable} from './acciones-evento.tsx';

export const metadata: Metadata = {title: 'Evento'};

const MEDIO = {efectivo: 'Efectivo', transferencia: 'Transferencia', tarjeta: 'Tarjeta'};

/** Lo que no hace falta mirar todos los días queda guardado, con lo importante escrito en el botón. */
function Guardado({titulo, dato, children}: {titulo: string; dato?: string; children: React.ReactNode}) {
  return (
    <details className="hoja group">
      <summary className="flex min-h-14 items-center justify-between gap-3 px-4"><span className="font-medium">{titulo}</span><span className="flex items-center gap-2 text-[0.875rem] text-tinta-2">{dato}<CaretDownIcon size={17} className="transition-transform duration-200 group-open:rotate-180" aria-hidden /></span></summary>
      <div className="border-t border-linea p-4">{children}</div>
    </details>
  );
}

export default async function Evento({params}: {params: Promise<{id: string}>}) {
  const {id} = await params;
  const ctx = await requerir('gerencia', 'dueno');
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [e, personas, quien, x] = await Promise.all([empresaActual(), gente(ctx), directorio(ctx), expediente(ctx, id).catch((err) => { if (err instanceof ErrorNucleo) return null; throw err; })]);
  if (!x) notFound();
  const {op, datos} = x;
  // Un aviso puede llevar a una orden suelta: esas viven en su propia lista.
  if (esEncargo(op)) redirect(`/panel/ordenes?ver=${id}`);
  const zona = e.zonaHoraria;
  const hora = (d: Date) => cuando(d, ctx.ahora, zona);
  const viva = op.estado !== 'cancelada' && op.estado !== 'cerrada';
  const vencida = op.estado === 'expirada' || (op.estado === 'tentativa' && op.expiraEn! <= ctx.ahora);
  const abierta = op.estado === 'tentativa' || op.estado === 'expirada';
  const pendiente = x.excepcion?.estado === 'pendiente' ? x.excepcion : null;
  const aprueba = x.politicas.aprobadores.some((p) => p === ctx.actor.perfil);
  const cambiable = (op.estado === 'tentativa' && !vencida) || (op.estado === 'confirmada' && op.inicio > ctx.ahora);
  const vivas = x.tareas.filter((t) => t.estado !== 'cancelada');
  const areas = [...new Set(x.tareas.map((t) => t.area))];
  const anticipo = anticipoDe(op.totalCentavos, x.politicas.anticipoPct);
  const saldo = op.totalCentavos - x.pagadoCentavos;
  const linea = {...op, vencida, aceptada: op.aceptadaVersion === op.versionActual, pagadoCentavos: x.pagadoCentavos};
  const estado = estadoDe(linea, ctx.ahora);
  const sigue = sigueDe({...linea, anticipoCentavos: anticipo, cambioDespues: op.aceptadaVersion !== null && op.aceptadaVersion !== op.versionActual, empezo: op.inicio <= ctx.ahora}, op.expiraEn && !vencida ? hora(op.expiraEn) : null);
  const enviar = {ruta: rutaDeCliente(id), contacto: op.contacto, saludo: `Hola, le comparto la cotización de «${op.titulo}», de ${e.nombre}. Ahí puede revisarla y aceptarla:`};
  const pago = {id, falta: abierta ? anticipo - x.pagadoCentavos : 0, saldo};
  const orden = viva && !vencida;
  const grande = 'boton boton-marca boton-grande w-full';
  const listas = vivas.filter((t) => t.estado === 'verificada').length;

  return (
    <div className="mx-auto grid max-w-2xl grid-cols-1 gap-4">
      <Refrescar segundos={30} />
      <header>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5"><h1 className="break-words">{op.titulo}</h1><Marca nivel={estado.nivel} texto={estado.texto} /></div>
        <p className="mt-1.5 text-[1.0625rem] first-letter:uppercase">{variosDias(op.inicio, op.fin) ? `${fechaLarga(op.inicio, zona)} al ${fechaLarga(op.fin, zona)}` : `${fechaLarga(op.inicio, zona)}, ${horario(op.inicio, op.fin, zona)}`}</p>
        <p className="text-tinta-2">{[x.recursos.join(' y '), `${op.cantidad} personas`, `n.º ${numeroDe(op.numero)}`].filter(Boolean).join(', ')}</p>
      </header>

      <section className="hoja p-5" aria-label="Qué sigue">
        <h2 className="text-xl text-balance">{sigue.dice}</h2>
        {sigue.porque && <p className="mt-1 text-tinta-2 first-letter:uppercase">{sigue.porque}</p>}
        {sigue.paso && (
          <div className="mt-4">
            {sigue.paso === 'enviar' ? <EnviarCotizacion {...enviar} clase={grande} />
              : sigue.paso === 'pago' ? <RegistrarPago {...pago} clase={grande} />
              : sigue.paso === 'precio' ? <Link href={`/panel/eventos/${id}/cambiar`} className={grande}>Ponerle precio</Link>
              : <Link href={`/orden/${id}`} className={grande}><FileTextIcon size={20} aria-hidden /> Ver la orden de pedido</Link>}
          </div>
        )}
        {pendiente && (
          <div className="mt-4 border-t border-linea pt-4">
            <p className="font-medium">Piden confirmarlo sin anticipo</p><p className="mt-0.5 text-tinta-2">{pendiente.motivo}</p>
            {aprueba ? <ResolverAqui id={pendiente.id} /> : <p className="mt-1 text-tinta-2">Esperando al dueño.</p>}
          </div>
        )}
        {x.excepcion?.estado === 'rechazada' && abierta && <p className="mt-3 text-tinta-2">El dueño no aprobó confirmarlo sin anticipo. {x.excepcion.nota}</p>}
      </section>

      {viva && (
        <div className="grid grid-cols-2 gap-2.5">
          {orden && sigue.paso !== 'orden' && <Link href={`/orden/${id}`} className="boton boton-2 boton-grande px-2"><FileTextIcon size={19} aria-hidden /> Orden</Link>}
          {cambiable && <Link href={`/panel/eventos/${id}/cambiar`} className="boton boton-2 boton-grande px-2"><PencilSimpleIcon size={19} aria-hidden /> Cambiar algo</Link>}
        </div>
      )}

      <section className="hoja p-5">
        <div className="flex items-baseline justify-between gap-4"><h2 className="text-lg">Dinero</h2><span className="text-tinta-2">Total {dinero(op.totalCentavos)}</span></div>
        <Barra parte={op.totalCentavos ? x.pagadoCentavos / op.totalCentavos : 0} className="mt-3 h-2.5" />
        <div className="mt-3 flex justify-between gap-4 text-lg"><span>Pagó <b>{dinero(x.pagadoCentavos)}</b></span><span>Debe <b>{dinero(Math.max(0, saldo))}</b></span></div>
        {op.confirmadaVia === 'excepcion' && <p className="mt-2 text-tinta-2">Se confirmó sin anticipo. {x.excepcion?.motivo}</p>}
        {x.pagos.length > 0 && (
          <ul className="mt-3 divide-y divide-linea border-t border-linea">
            {x.pagos.map((p) => (
              <li key={p.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 pt-3 pb-2">
                <span className="min-w-0"><span className={`block font-medium ${p.anuladoEn ? 'text-tinta-3 line-through' : ''}`}>{dinero(p.montoCentavos)}</span><span className="block text-[0.875rem] text-tinta-2">{p.anuladoEn ? 'Anulado' : [p.medio ? MEDIO[p.medio] : p.referencia, hora(p.registradoEn), p.quien].filter(Boolean).join(', ')}</span></span>
                {p.comprobante && <a className="quieto" href={`/api/comprobantes/${p.id}`} target="_blank" rel="noreferrer">Ver foto</a>}
                {!p.anuladoEn && viva && <span className="col-span-full"><AnularPago id={p.id} monto={dinero(p.montoCentavos)} /></span>}
              </li>
            ))}
          </ul>
        )}
        {viva && saldo > 0 && op.totalCentavos > 0 && sigue.paso !== 'pago' && <div className="mt-3"><RegistrarPago {...pago} clase="boton boton-2 w-full" /></div>}
      </section>

      <Guardado titulo="Lo acordado" dato={datos.items.length ? `${datos.items.length} ${datos.items.length === 1 ? 'cosa' : 'cosas'}` : undefined}>
        <dl className="grid gap-3">
          <Dato nombre="Cliente">{op.cliente}{op.contacto && `, ${op.contacto}`}</Dato>
          <Dato nombre="Personas">{cuantosSon(op.cantidad, datos.ninos ?? 0)}</Dato>
          {datos.items.map((i, n) => (
            <div key={n} className="flex justify-between gap-4 border-t border-linea pt-3">
              <div className="min-w-0"><dt className="font-medium break-words">{cuantoDe(i)}{i.hora && `, ${i.hora}`}</dt>{i.incluye && <dd><ul className="mt-1 text-tinta-2">{i.incluye.map((y, m) => <li key={m}>{y}</li>)}</ul></dd>}</div>
              {i.precioCentavos !== undefined && <dd className="shrink-0">{dinero(valorDe(i))}</dd>}
            </div>
          ))}
          {datos.ajusteCentavos !== undefined && <div className="flex justify-between gap-4 border-t border-linea pt-3"><dt>{datos.ajusteCentavos < 0 ? 'Descuento' : 'Precio acordado'}</dt><dd>{datos.ajusteCentavos < 0 && '−'}{dinero(Math.abs(datos.ajusteCentavos))}</dd></div>}
          {(datos.montaje || datos.detalles?.length) && <div className="grid gap-3 border-t border-linea pt-3">{datos.montaje && <Dato nombre={e.vocabulario.montaje}>{datos.montaje}</Dato>}{datos.detalles?.map((d) => <Dato key={d.nombre} nombre={d.nombre}>{d.valor}</Dato>)}</div>}
          {datos.notas && <div className="border-t border-linea pt-3"><Dato nombre="No olvidar"><span className="whitespace-pre-line">{datos.notas}</span></Dato></div>}
        </dl>
      </Guardado>

      <div className="flex min-h-14 items-center justify-between gap-3 px-1"><p>Responde <b>{x.responde.nombre}</b></p>{viva && <Responsable id={id} actual={x.responde.id} gente={[...quien.jefes('gerencia', 'dueno'), ...personas].filter((p, i, t) => t.findIndex((y) => y.id === p.id) === i).map((p) => ({id: p.id, nombre: p.nombre}))} />}</div>

      <Guardado titulo="Cómo va el equipo" dato={vivas.length ? `${listas} de ${vivas.length} listas` : 'Al confirmar'}>
        {!areas.length ? <p className="text-tinta-2">Cuando se confirme, cada área recibe lo suyo.</p> : (
          <div className="grid gap-5">
            {viva && !vencida && <Etapas v={{...etapaDe({...op, pagadoCentavos: x.pagadoCentavos, luces: vivas}, ctx.ahora), luces: vivas}} />}
            {areas.map((area) => {
              const suyas = x.tareas.filter((t) => t.area === area);
              return (
                <section key={area}>
                  <div className="flex items-center justify-between gap-4 pb-2">
                    <h3 className="flex min-w-0 items-center gap-2.5 text-[0.9375rem]"><IconoArea clave={suyas[0].areaClave} className="size-8" tamano={17} /> {area}</h3>
                    <Luces className="focos-grandes shrink-0" luces={suyas.filter((t) => t.estado !== 'cancelada').map((t) => ({...t, trabada: t.estado === 'bloqueada' || ctx.ahora > t.venceEn}))} />
                  </div>
                  <ul className="divide-y divide-linea border-t border-linea">
                    {suyas.map((t) => (
                      <li key={t.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 py-3">
                        {t.estado !== 'cancelada' && <Estado luz={luzDe({...t, trabada: t.estado === 'bloqueada' || ctx.ahora > t.venceEn})} />}
                        <div className="min-w-0 flex-1 basis-44">
                          <p className="font-medium">{t.titulo}{t.cantidadRequerida ? <span className="ml-1.5 font-normal text-tinta-2">{t.cantidadContada ?? 0} de {t.cantidadRequerida}</span> : ''}</p>
                          <p className="text-[0.8125rem] text-tinta-2">{t.cerro ? `${t.cerro}, ${hora(t.cerradaEn!)}` : t.activaEn > ctx.ahora ? `Se activa ${hora(t.activaEn)}` : `${t.venceEn < ctx.ahora ? 'Venció' : 'Hasta'} ${hora(t.venceEn)}`}</p>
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
                </section>
              );
            })}
          </div>
        )}
      </Guardado>

      <Guardado titulo="Todo lo que pasó" dato={op.versionActual > 1 ? `Versión ${op.versionActual}` : undefined}>
        <ol className="text-[0.9375rem]">
          {x.historial.map((h, i) => (
            <li key={h.id} className="relative pb-4 pl-5 last:pb-0">
              {i < x.historial.length - 1 && <span className="absolute top-3 bottom-0 left-[2.5px] w-px translate-y-1 bg-linea-2" aria-hidden />}
              <span className={`absolute top-2 left-0 size-1.5 rounded-full ${i ? 'bg-apagado' : 'bg-tinta'}`} aria-hidden />
              <p><span className="font-medium">{h.actorNombre}</span> {hecho(h.accion, h.detalle)}.</p>
              <p className="text-[0.8125rem] text-tinta-2 first-letter:uppercase">{hora(h.en)}</p>
            </li>
          ))}
        </ol>
      </Guardado>

      {viva && (
        <Guardado titulo="Más opciones">
          <div className="-my-2 grid justify-items-start gap-1">
            {op.totalCentavos > 0 && !vencida && sigue.paso !== 'enviar' && op.inicio > ctx.ahora && <EnviarCotizacion {...enviar} clase="quieto" texto="Enviar al cliente otra vez" />}
            {abierta && !pendiente && <PedirExcepcion id={id} />}
            <CancelarEvento id={id} />
          </div>
        </Guardado>
      )}
    </div>
  );
}

const Dato = ({nombre, children}: {nombre: string; children: React.ReactNode}) => <div className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-3"><dt className="text-tinta-2">{nombre}</dt><dd className="font-medium break-words">{children}</dd></div>;
