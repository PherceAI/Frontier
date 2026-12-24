'use client';

import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {useEffect, useMemo, useState} from 'react';
import {accionOcupados, accionPrever, accionPublicar, accionReservar} from '@/app/acciones.ts';
import {IconoArea} from '@/componentes/area.tsx';
import {CheckIcon, PlusIcon, UsersIcon, XIcon} from '@/componentes/iconos.ts';
import {dibujoDeClase} from '@/componentes/mando/pista.tsx';
import {dibujoDe} from '@/componentes/mando/simbolo.tsx';
import {Aviso} from '@/componentes/ui.tsx';
import {usarAccion} from '@/componentes/usar-accion.ts';
import {aCentavos, dinero} from '@/lib/dinero.ts';
import {aUtc, cuando, sumarDias} from '@/lib/fechas.ts';
import type {Efecto} from '@/nucleo/versiones.ts';
import {clasesDe, explotar, type Clase, type Politicas, type Regla, type Vocabulario} from '@/nucleo/reglas.ts';

const VACIO = {clase: '', fechaFin: '', titulo: '', cliente: '', contacto: '', fecha: '', desde: '09:00', hasta: '13:00', cantidad: '', total: '', montaje: '', notas: ''};
// Un grupo llega por la tarde y se va por la mañana; un evento empieza y termina el mismo día.
const HORAS = (clase: Clase, fecha: string) => (clase.estadia ? {desde: '14:00', hasta: '11:00', fechaFin: sumarDias(fecha, 2)} : {desde: '09:00', hasta: '13:00', fechaFin: ''});
const ITEM = {descripcion: '', cantidad: '1', categoria: ''};

interface Props {
  zona: string;
  hoy: string;
  fecha: string;
  recurso: string | null;
  clase?: string;
  vocabulario: Vocabulario;
  politicas: Politicas;
  areas: {clave: string; nombre: string}[];
  recursos: {id: string; nombre: string; capacidad: number | null}[];
  categorias: {clave: string; nombre: string; sinonimos: string[]}[];
  reglas: Regla[];
  /** Para cambiar una reserva que ya existe. */
  editar?: {id: string; confirmada: boolean; campos: typeof VACIO; recursoIds: string[]; items: (typeof ITEM)[]};
}

const tranquila = (a: Efecto) => !a.revisan.length && !a.nuevas.length && !a.yaNo.length;
const mayuscula = (s: string) => s.replace(/^./, (x) => x.toUpperCase());
const simple = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');

export function Formulario(p: Props) {
  const router = useRouter();
  const v = p.vocabulario;
  const clases = clasesDe(v);
  const inicial = clases.find((c) => c.clave === p.clase) ?? clases[0];
  const [f, setF] = useState(p.editar?.campos ?? {...VACIO, clase: inicial.clave, fecha: p.fecha, ...HORAS(inicial, p.fecha)});
  const clase = clases.find((c) => c.clave === f.clase) ?? clases[0];
  const [elegidos, setElegidos] = useState<string[]>(p.editar?.recursoIds ?? (p.recurso ? [p.recurso] : []));
  const [items, setItems] = useState(p.editar?.items.length ? p.editar.items : [ITEM]);
  const [motivo, setMotivo] = useState('');
  const [efecto, setEfecto] = useState<{cambios: string[]; areas: Efecto[]; error?: string} | null>(null);
  const [ocupados, setOcupados] = useState<{recursoId: string; titulo: string}[]>([]);
  const {ocupado, aviso, correr} = usarAccion();

  const poner = (campo: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({...f, [campo]: e.target.value});
  const cambiarItem = (i: number, cambio: Partial<typeof ITEM>) => setItems(items.map((x, j) => (j === i ? {...x, ...cambio} : x)));
  /** Sugiere la categoría por sinónimos. La persona puede cambiarla. */
  const adivinar = (texto: string) => p.categorias.find((c) => [c.nombre, ...c.sinonimos].some((s) => simple(texto).includes(simple(s))))?.clave;

  // Al cambiar el horario se pregunta qué está ocupado. Si una respuesta vieja llega tarde, se ignora.
  useEffect(() => {
    let vigente = true;
    const id = setTimeout(() => {
      accionOcupados(f.fecha, f.desde, f.hasta, p.editar?.id).then((o) => vigente && setOcupados(o)).catch(() => {});
    }, 250);
    return () => { vigente = false; clearTimeout(id); };
  }, [f.fecha, f.desde, f.hasta, p.editar?.id]);

  const pasaMedianoche = !clase.estadia && Boolean(f.desde && f.hasta && f.hasta <= f.desde);
  const noches = clase.estadia ? Math.round((Date.parse(f.fechaFin) - Date.parse(f.fecha)) / 86_400_000) : 0;
  const cantidad = Number(f.cantidad);
  const limpios = items.filter((i) => i.descripcion.trim()).map((i) => ({descripcion: i.descripcion.trim(), cantidad: Math.max(1, Number(i.cantidad) || 1), categoria: i.categoria || null}));
  const libres = clase.sinRecurso ? [] : elegidos.filter((id) => !ocupados.some((o) => o.recursoId === id));
  const cupo = p.recursos.filter((r) => libres.includes(r.id)).reduce((s, r) => s + (r.capacidad ?? Infinity), 0);
  const lugar = clase.sinRecurso || libres.length > 0;
  const total = aCentavos(f.total);

  // Las mismas reglas que usará el servidor al confirmar.
  const previa = useMemo(() => {
    const inicio = aUtc(f.fecha, f.desde, p.zona);
    const fin = aUtc(clase.estadia ? f.fechaFin : pasaMedianoche ? sumarDias(f.fecha, 1) : f.fecha, f.hasta, p.zona);
    if (!inicio || !fin || !(cantidad > 0)) return null;
    const ahora = new Date();
    const derivados = explotar({
      clase: clase.clave, titulo: f.titulo || v.operacion, cliente: f.cliente || 'el cliente', inicio, fin, cantidad, montaje: f.montaje || null, items: limpios, via: 'anticipo',
      recursos: p.recursos.filter((r) => libres.includes(r.id)).map((r) => r.nombre).concat(libres.length ? [] : [v.recurso.toLowerCase()]),
    }, p.reglas, ahora, p.zona);
    return p.areas.map((a) => ({...a, tareas: derivados.filter((d) => d.area === a.clave).map((d) => ({...d, hora: cuando(d.activaEn, ahora, p.zona)}))})).filter((a) => a.tareas.length);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f, items, elegidos, ocupados]);

  // Al cambiar una reserva, el servidor dice a quién afecta. Nada se guarda hasta publicar.
  useEffect(() => {
    if (!p.editar) return;
    let vigente = true;
    const id = setTimeout(() => {
      accionPrever(p.editar!.id, {...f, cantidad, recursoIds: libres, items: limpios})
        .then((r) => vigente && setEfecto(r.ok ? r.datos! : {cambios: [], areas: [], error: r.mensaje})).catch(() => {});
    }, 400);
    return () => { vigente = false; clearTimeout(id); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f, items, elegidos, ocupados]);

  // Lo que se pide a diario, a un toque: a un grupo, sus habitaciones; a un evento, el sonido.
  const suyas = clase.sugiere?.flatMap((s) => p.categorias.filter((c) => c.clave === s)) ?? p.categorias.filter((c) => c.sinonimos.length);
  const sugeridos = suyas.flatMap((c) => c.sinonimos.slice(0, Math.max(2, Math.floor(12 / suyas.length))).map((s) => ({texto: mayuscula(s), categoria: c.clave})));
  const puesto = (s: {texto: string}) => items.findIndex((i) => simple(i.descripcion) === simple(s.texto));
  const quitar = (i: number) => setItems(items.length > 1 ? items.filter((_, j) => j !== i) : [ITEM]);
  const agregar = (s: (typeof sugeridos)[number]) => {
    const nuevo = {descripcion: s.texto, cantidad: '1', categoria: s.categoria};
    const hueco = items.findIndex((i) => !i.descripcion.trim());
    setItems(hueco < 0 ? [...items, nuevo] : items.map((x, j) => (j === hueco ? nuevo : x)));
  };

  function enviar(e: React.FormEvent) {
    e.preventDefault();
    const datos = {...f, cantidad, recursoIds: libres, items: limpios};
    if (p.editar) { const {id} = p.editar; correr(() => accionPublicar(id, datos, motivo), () => router.push(`/panel/eventos/${id}`)); return; }
    correr(() => accionReservar(datos), (d) => d && router.push(`/panel/eventos/${d.id}`));
  }

  return (
    <form onSubmit={enviar} className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_21rem]">
      <div className="hoja space-y-7 p-5 sm:p-7">
        {!p.editar && clases.length > 1 && (
          <fieldset>
            <legend className="sr-only">Qué vas a reservar</legend>
            <div className="grid grid-cols-2 gap-2 sm:max-w-sm">
              {clases.map((c) => {
                const Dibujo = dibujoDeClase(c);
                return (
                  <label key={c.clave} className="opcion group min-h-12 gap-2.5 px-3.5 font-medium hover:border-apagado">
                    <input type="radio" name="clase" className="sr-only" checked={c.clave === clase.clave} onChange={() => setF({...f, clase: c.clave, ...HORAS(c, f.fecha)})} />
                    <Dibujo size={19} className="text-tinta-2 group-has-checked:text-marca" aria-hidden />{c.nombre}
                  </label>
                );
              })}
            </div>
          </fieldset>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="etiqueta" htmlFor="titulo">Nombre</label>
            <input id="titulo" className="campo" value={f.titulo} onChange={poner('titulo')} maxLength={120} required />
          </div>
          <div>
            <label className="etiqueta" htmlFor="cliente">Cliente</label>
            <input id="cliente" className="campo" value={f.cliente} onChange={poner('cliente')} maxLength={120} required />
          </div>
          <div>
            <label className="etiqueta" htmlFor="contacto">Contacto (opcional)</label>
            <input id="contacto" className="campo" value={f.contacto} onChange={poner('contacto')} maxLength={120} />
          </div>
        </div>

        <div className={`grid grid-cols-2 gap-4 ${clase.estadia ? 'sm:grid-cols-[1.3fr_1fr_1.3fr_1fr_1fr]' : 'sm:grid-cols-[1.35fr_1fr_1fr_1fr]'}`}>
          <div className={clase.estadia ? '' : 'col-span-2 sm:col-span-1'}>
            <label className="etiqueta" htmlFor="fecha">{clase.estadia ? 'Llegan' : 'Fecha'}</label>
            <input id="fecha" type="date" className="campo" min={p.hoy} value={f.fecha} required
              onChange={(e) => { const fecha = e.target.value; setF({...f, fecha, fechaFin: clase.estadia && aUtc(fecha, '00:00', p.zona) && f.fechaFin <= fecha ? sumarDias(fecha, Math.max(1, noches)) : f.fechaFin}); }} />
          </div>
          <div>
            <label className="etiqueta" htmlFor="desde">{clase.estadia ? 'Hora' : 'Empieza'}</label>
            <input id="desde" type="time" className="campo" value={f.desde} onChange={poner('desde')} required />
          </div>
          {clase.estadia && (
            <div>
              <label className="etiqueta" htmlFor="fechaFin">Se van</label>
              <input id="fechaFin" type="date" className="campo" min={f.fecha} value={f.fechaFin} onChange={poner('fechaFin')} required />
            </div>
          )}
          <div>
            <label className="etiqueta" htmlFor="hasta">{clase.estadia ? <>Hora<span className="sr-only"> de salida</span></> : 'Termina'}</label>
            <input id="hasta" type="time" className="campo" value={f.hasta} onChange={poner('hasta')} aria-describedby="nota-hora" required />
          </div>
          <div className="col-span-2 sm:col-span-1">
            <label className="etiqueta" htmlFor="cantidad">{v.cantidad}</label>
            <input id="cantidad" className="campo" inputMode="numeric" value={f.cantidad} onChange={(e) => setF({...f, cantidad: e.target.value.replace(/\D/g, '').slice(0, 6)})} required />
          </div>
          <p id="nota-hora" className="col-span-full -mt-2 text-sm text-tinta-2 empty:hidden">{pasaMedianoche ? 'Termina al día siguiente.' : noches > 0 ? `${noches} ${noches === 1 ? 'noche' : 'noches'}` : ''}</p>
        </div>

        {!clase.sinRecurso && <fieldset>
          <legend className="etiqueta">{v.recursos}</legend>
          {!p.recursos.length && <p className="text-tinta-2">Todavía no hay ninguno para elegir. <Link className="enlace" href="/panel/espacios">Agrégalos aquí</Link> y vuelve.</p>}
          <div className="grid gap-2 sm:grid-cols-3">
            {p.recursos.map((r) => {
              const por = ocupados.find((o) => o.recursoId === r.id);
              return (
                <label key={r.id} className={`opcion px-3.5 py-2.5 ${por ? '!cursor-default !border-linea bg-suave text-tinta-2' : 'hover:border-apagado'}`}>
                  <input type="checkbox" disabled={Boolean(por)} checked={!por && elegidos.includes(r.id)}
                    onChange={(e) => setElegidos(e.target.checked ? [...elegidos, r.id] : elegidos.filter((x) => x !== r.id))} />
                  <span><span className="block font-medium">{r.nombre}</span><span className="flex items-center gap-1.5 text-[0.8125rem] text-tinta-2">{por ? `Ocupado por «${por.titulo}»` : r.capacidad ? <><UsersIcon size={14} aria-hidden />Hasta {r.capacidad}</> : ''}</span></span>
                </label>
              );
            })}
          </div>
          {libres.length > 0 && cantidad > cupo && <p className="mt-2 text-sm font-medium text-rojo-tinta">No alcanza: lo elegido admite hasta {cupo}.</p>}
        </fieldset>}

        <fieldset>
          <legend className="etiqueta">Qué incluye</legend>
          <ul className="mb-4 flex flex-wrap gap-1.5" aria-label="Agregar con un toque">
            {sugeridos.map((s) => {
              const Dibujo = dibujoDe(s.texto);
              return <li key={s.texto}><button type="button" aria-pressed={puesto(s) >= 0} onClick={() => (puesto(s) >= 0 ? quitar(puesto(s)) : agregar(s))} className="boton boton-2 boton-chico aria-pressed:!border-marca aria-pressed:!bg-marca-suave aria-pressed:!text-marca-2"><Dibujo size={15} className="text-tinta-2" aria-hidden />{s.texto}</button></li>;
            })}
          </ul>
          <ul className="space-y-5 sm:space-y-2">
            {items.map((it, i) => (
              <li key={i} className="grid grid-cols-[minmax(0,1fr)_4.5rem_2.75rem] gap-2 sm:grid-cols-[minmax(0,1fr)_9rem_4.5rem_2.25rem]">
                <input className="campo col-span-3 sm:col-span-1" aria-label={`Ítem ${i + 1}`} placeholder="O escríbelo aquí" value={it.descripcion} maxLength={200}
                  onChange={(e) => cambiarItem(i, {descripcion: e.target.value, categoria: adivinar(e.target.value) ?? it.categoria})} />
                <select className="campo" aria-label={`Tipo del ítem ${i + 1}`} value={it.categoria} onChange={(e) => cambiarItem(i, {categoria: e.target.value})}>
                  <option value="">Tipo…</option>
                  {p.categorias.map((c) => <option key={c.clave} value={c.clave}>{c.nombre}</option>)}
                </select>
                <input className="campo px-2 text-center" aria-label={`Cantidad del ítem ${i + 1}`} inputMode="numeric" value={it.cantidad} onChange={(e) => cambiarItem(i, {cantidad: e.target.value.replace(/\D/g, '').slice(0, 6)})} />
                <button type="button" className="boton boton-icono" aria-label={`Quitar ítem ${i + 1}`} onClick={() => quitar(i)}><XIcon size={15} /></button>
              </li>
            ))}
          </ul>
          <button type="button" className="mt-2 flex min-h-9 items-center gap-1.5 text-[0.8125rem] font-medium text-marca" onClick={() => setItems([...items, ITEM])}><PlusIcon size={14} aria-hidden /> Agregar otro</button>
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-2">
          {!clase.sinRecurso && <div>
            <label className="etiqueta" htmlFor="montaje">{v.montaje}</label>
            <input id="montaje" className="campo" value={f.montaje} onChange={poner('montaje')} maxLength={120} />
          </div>}
          <div>
            <label className="etiqueta" htmlFor="total">Valor total</label>
            <input id="total" className="campo" inputMode="decimal" placeholder="1.200,50" value={f.total} onChange={poner('total')} aria-describedby="nota-total" />
            <p id="nota-total" className="mt-1 text-sm text-tinta-2">
              {f.total && total === null ? 'No se entiende el monto.' : total ? `Se confirma con ${dinero(Math.ceil((total * p.politicas.anticipoPct) / 100))} de anticipo.` : `Anticipo: ${p.politicas.anticipoPct} %.`}
            </p>
          </div>
          <div className="sm:col-span-2">
            <label className="etiqueta" htmlFor="notas">Notas (opcional)</label>
            <textarea id="notas" className="campo min-h-20" value={f.notas} onChange={poner('notas')} maxLength={2000} />
          </div>
        </div>
      </div>

      {p.editar ? (
        <aside className="hoja p-5 xl:sticky xl:top-[5rem]">
          <h2 className="text-[0.9375rem]">A quién afecta</h2>
          {efecto?.error ? <p className="mt-3 rounded-2xl bg-rojo-suave px-4 py-3 text-sm font-medium text-rojo-tinta">{efecto.error}</p>
            : !efecto?.cambios.length ? <p className="mt-2 text-tinta-2">Cambia algo y aquí verás quién tiene que revisar y quién puede seguir tranquilo.</p> : (
              <>
                <ul className="mt-4 grid gap-1.5">{efecto.cambios.map((c) => <li key={c} className="entra rounded-xl bg-marca-suave px-3 py-1.5 font-medium text-marca-2">{c}</li>)}</ul>
                {p.editar.confirmada ? (
                  <ul className="mt-4 divide-y divide-linea">
                    {[...efecto.areas].sort((a, b) => Number(tranquila(a)) - Number(tranquila(b))).map((a) => (
                      <li key={a.clave} className={`flex items-start gap-3.5 py-3.5 transition-opacity duration-500 ${tranquila(a) ? 'opacity-70' : ''}`}>
                        <IconoArea clave={a.clave} />
                        <div className="min-w-0 flex-1 text-[0.8125rem]">
                          <p className="font-medium">{a.nombre}</p>
                          {tranquila(a) && <p className="flex items-center gap-1.5 text-tinta-2"><CheckIcon size={13} weight="bold" aria-hidden /> Sigue igual, no se le avisa</p>}
                          {a.revisan.length > 0 && <p className="text-amarillo-tinta"><b>Revisa otra vez:</b> {a.revisan.join(', ')}</p>}
                          {a.nuevas.length > 0 && <p className="text-marca-2"><b>Se suma:</b> {a.nuevas.join(', ')}</p>}
                          {a.yaNo.length > 0 && <p className="text-tinta-2"><b>Ya no hace falta:</b> {a.yaNo.join(', ')}</p>}
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : <p className="mt-4 text-tinta-2">Aún no está confirmada, así que nadie tiene tareas todavía.</p>}
                <label className="etiqueta mt-4" htmlFor="motivo">¿Por qué cambia? (opcional)</label>
                <input id="motivo" className="campo" value={motivo} maxLength={300} onChange={(e) => setMotivo(e.target.value)} />
              </>
            )}
          <button className="boton mt-4 w-full" disabled={ocupado || !efecto?.cambios.length}>{ocupado ? 'Publicando…' : 'Publicar cambio'}</button>
          <Aviso aviso={aviso} />
        </aside>
      ) : (
      <aside className="hoja p-5 xl:sticky xl:top-[5rem]">
        <h2 className="text-[0.9375rem]">Reparto automático</h2>
        {/* Cada área que la reserva necesita aparece con sus tareas a medida que se llena el formulario. */}
        {previa ? (
          <ul className="mt-3 grid gap-3 border-t border-linea pt-3">
            {previa.map((a) => {
              return (
                <li key={a.clave} className="entra">
                  <p className="flex items-center gap-2.5 font-medium"><IconoArea clave={a.clave} className="size-7" tamano={15} />{a.nombre}</p>
                  <ul className="mt-0.5 ml-3.5">
                    {a.tareas.map((t) => (
                      <li key={t.clave} className="rama flex min-h-7 items-center justify-between gap-3 text-[0.8125rem]">
                        <span className="flex min-w-0 gap-1.5"><span className="truncate" title={t.titulo}>{t.titulo}</span>{t.cantidadRequerida ? <span className="font-medium">{t.cantidadRequerida}</span> : ''}</span>
                        <span className={`shrink-0 ${t.margenCorto ? 'font-medium text-naranja-tinta' : 'text-tinta-2'}`}>{t.margenCorto ? 'ya mismo' : t.hora}</span>
                      </li>
                    ))}
                  </ul>
                </li>
              );
            })}
          </ul>
        ) : <p className="mt-1 text-tinta-2">Pon la fecha y {v.cantidad.toLowerCase()} para ver el reparto.</p>}
        <button className="boton mt-4 w-full" disabled={ocupado || !lugar}>{ocupado ? 'Reservando…' : `Reservar ${p.politicas.tentativaHoras} horas`}</button>
        <p className="mt-2 text-center text-[0.8125rem] text-tinta-2">{lugar ? 'El equipo recibe las tareas cuando se confirme.' : 'Elige dónde será para poder reservar.'}</p>
        <Aviso aviso={aviso} />
      </aside>
      )}
    </form>
  );
}
