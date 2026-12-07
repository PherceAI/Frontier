'use client';

import {useRouter} from 'next/navigation';
import {useEffect, useMemo, useState} from 'react';
import {Plus, X} from 'lucide-react';
import {accionOcupados, accionReservar} from '@/app/acciones.ts';
import {IconoArea} from '@/componentes/area.tsx';
import {Aviso, Logo} from '@/componentes/ui.tsx';
import {usarAccion} from '@/componentes/usar-accion.ts';
import {aCentavos, dinero} from '@/lib/dinero.ts';
import {aUtc, cuando, sumarDias} from '@/lib/fechas.ts';
import {explotar, type Politicas, type Regla, type Vocabulario} from '@/nucleo/reglas.ts';

interface Props {
  zona: string;
  hoy: string;
  fecha: string;
  recurso: string | null;
  vocabulario: Vocabulario;
  politicas: Politicas;
  areas: {clave: string; nombre: string}[];
  recursos: {id: string; nombre: string; capacidad: number | null}[];
  categorias: {clave: string; nombre: string; sinonimos: string[]}[];
  reglas: Regla[];
}

const ITEM = {descripcion: '', cantidad: '1', categoria: ''};
const simple = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');

export function Formulario(p: Props) {
  const router = useRouter();
  const v = p.vocabulario;
  const [f, setF] = useState({titulo: '', cliente: '', contacto: '', fecha: p.fecha, desde: '09:00', hasta: '13:00', cantidad: '', total: '', montaje: '', notas: ''});
  const [elegidos, setElegidos] = useState<string[]>(p.recurso ? [p.recurso] : []);
  const [items, setItems] = useState([ITEM]);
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
      accionOcupados(f.fecha, f.desde, f.hasta).then((o) => vigente && setOcupados(o)).catch(() => {});
    }, 250);
    return () => { vigente = false; clearTimeout(id); };
  }, [f.fecha, f.desde, f.hasta]);

  const pasaMedianoche = Boolean(f.desde && f.hasta && f.hasta <= f.desde);
  const cantidad = Number(f.cantidad);
  const limpios = items.filter((i) => i.descripcion.trim()).map((i) => ({descripcion: i.descripcion.trim(), cantidad: Math.max(1, Number(i.cantidad) || 1), categoria: i.categoria || null}));
  const libres = elegidos.filter((id) => !ocupados.some((o) => o.recursoId === id));
  const cupo = p.recursos.filter((r) => libres.includes(r.id)).reduce((s, r) => s + (r.capacidad ?? Infinity), 0);
  const total = aCentavos(f.total);

  // Las mismas reglas que usará el servidor al confirmar.
  const previa = useMemo(() => {
    const inicio = aUtc(f.fecha, f.desde, p.zona);
    const fin = aUtc(pasaMedianoche ? sumarDias(f.fecha, 1) : f.fecha, f.hasta, p.zona);
    if (!inicio || !fin || !(cantidad > 0)) return null;
    const ahora = new Date();
    const derivados = explotar({
      titulo: f.titulo || v.operacion, cliente: f.cliente || 'el cliente', inicio, fin, cantidad, montaje: f.montaje || null, items: limpios, via: 'anticipo',
      recursos: p.recursos.filter((r) => libres.includes(r.id)).map((r) => r.nombre).concat(libres.length ? [] : [v.recurso.toLowerCase()]),
    }, p.reglas, ahora);
    return p.areas.map((a) => ({...a, tareas: derivados.filter((d) => d.area === a.clave).map((d) => ({...d, hora: cuando(d.activaEn, ahora, p.zona)}))})).filter((a) => a.tareas.length);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f, items, elegidos, ocupados]);

  function enviar(e: React.FormEvent) {
    e.preventDefault();
    correr(() => accionReservar({...f, cantidad, recursoIds: libres, items: limpios}), (d) => d && router.push(`/panel/eventos/${d.id}`));
  }

  return (
    <form onSubmit={enviar} className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_23rem]">
      <div className="hoja space-y-9 p-5 sm:p-8">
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

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-[1.35fr_1fr_1fr_1fr]">
          <div className="col-span-2 sm:col-span-1">
            <label className="etiqueta" htmlFor="fecha">Fecha</label>
            <input id="fecha" type="date" className="campo" min={p.hoy} value={f.fecha} onChange={poner('fecha')} required />
          </div>
          <div>
            <label className="etiqueta" htmlFor="desde">Empieza</label>
            <input id="desde" type="time" className="campo" value={f.desde} onChange={poner('desde')} required />
          </div>
          <div>
            <label className="etiqueta" htmlFor="hasta">Termina</label>
            <input id="hasta" type="time" className="campo" value={f.hasta} onChange={poner('hasta')} aria-describedby="nota-hora" required />
          </div>
          <div className="col-span-2 sm:col-span-1">
            <label className="etiqueta" htmlFor="cantidad">{v.cantidad}</label>
            <input id="cantidad" className="campo" inputMode="numeric" value={f.cantidad} onChange={(e) => setF({...f, cantidad: e.target.value.replace(/\D/g, '').slice(0, 6)})} required />
          </div>
          <p id="nota-hora" className="col-span-full -mt-2 text-sm text-tinta-2 empty:hidden">{pasaMedianoche && 'Termina al día siguiente.'}</p>
        </div>

        <fieldset>
          <legend className="etiqueta">{v.recursos}</legend>
          <div className="grid gap-3 sm:grid-cols-3">
            {p.recursos.map((r) => {
              const por = ocupados.find((o) => o.recursoId === r.id);
              return (
                <label key={r.id} className={`opcion min-h-18 px-4 py-3 ${por ? '!cursor-default !border-linea bg-suave text-tinta-2' : 'hover:border-[#98a4c0]'}`}>
                  <input type="checkbox" disabled={Boolean(por)} checked={!por && elegidos.includes(r.id)}
                    onChange={(e) => setElegidos(e.target.checked ? [...elegidos, r.id] : elegidos.filter((x) => x !== r.id))} />
                  <span><b className="block">{r.nombre}</b><span className="text-sm">{por ? `Ocupado por «${por.titulo}»` : r.capacidad ? `Hasta ${r.capacidad}` : ''}</span></span>
                </label>
              );
            })}
          </div>
          {libres.length > 0 && cantidad > cupo && <p className="mt-2 text-sm font-medium text-rojo-tinta">No alcanza: lo elegido admite hasta {cupo}.</p>}
        </fieldset>

        <fieldset>
          <legend className="etiqueta">Qué incluye</legend>
          <ul className="space-y-5 sm:space-y-2">
            {items.map((it, i) => (
              <li key={i} className="grid grid-cols-[minmax(0,1fr)_4.5rem_2.75rem] gap-2 sm:grid-cols-[minmax(0,1fr)_10rem_4.5rem_2.75rem]">
                <input className="campo col-span-3 sm:col-span-1" aria-label={`Ítem ${i + 1}`} placeholder="Micrófono inalámbrico" value={it.descripcion} maxLength={200}
                  onChange={(e) => cambiarItem(i, {descripcion: e.target.value, categoria: adivinar(e.target.value) ?? it.categoria})} />
                <select className="campo" aria-label={`Tipo del ítem ${i + 1}`} value={it.categoria} onChange={(e) => cambiarItem(i, {categoria: e.target.value})}>
                  <option value="">Tipo…</option>
                  {p.categorias.map((c) => <option key={c.clave} value={c.clave}>{c.nombre}</option>)}
                </select>
                <input className="campo px-2 text-center" aria-label={`Cantidad del ítem ${i + 1}`} inputMode="numeric" value={it.cantidad} onChange={(e) => cambiarItem(i, {cantidad: e.target.value.replace(/\D/g, '').slice(0, 6)})} />
                <button type="button" className="boton boton-2 w-11 px-0" aria-label={`Quitar ítem ${i + 1}`} onClick={() => setItems(items.length > 1 ? items.filter((_, j) => j !== i) : [ITEM])}><X size={18} /></button>
              </li>
            ))}
          </ul>
          <button type="button" className="mt-2 flex min-h-11 items-center gap-2 text-sm font-medium text-azul" onClick={() => setItems([...items, ITEM])}><Plus size={18} aria-hidden /> Agregar otro</button>
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="etiqueta" htmlFor="montaje">{v.montaje}</label>
            <input id="montaje" className="campo" value={f.montaje} onChange={poner('montaje')} maxLength={120} />
          </div>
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

      <aside className="hoja p-5 sm:p-6 xl:sticky xl:top-10">
        <h2 className="flex items-center gap-2.5 text-lg"><Logo className="size-7" /> Torre repartirá esto</h2>
        {previa ? (
          <dl className="mt-4 divide-y divide-linea border-y border-linea">
            {previa.map((a) => (
              <div key={a.clave} className="py-3.5">
                <dt className="mb-2 flex items-center gap-2.5 text-sm font-semibold"><IconoArea clave={a.clave} className="size-8 rounded-[10px]" tamano={16} /> {a.nombre}</dt>
                {a.tareas.map((t) => (
                  <dd key={t.clave} className="mt-1 flex justify-between gap-3 text-sm">
                    <span>{t.titulo}{t.cantidadRequerida ? ` (${t.cantidadRequerida})` : ''}</span>
                    <span className={`shrink-0 ${t.margenCorto ? 'font-medium text-naranja-tinta' : 'text-tinta-2'}`}>{t.margenCorto ? 'ya mismo' : t.hora}</span>
                  </dd>
                ))}
              </div>
            ))}
          </dl>
        ) : <p className="mt-2 text-tinta-2">Pon la fecha y {v.cantidad.toLowerCase()} para verlas.</p>}
        <button className="boton boton-grande mt-6 w-full" disabled={ocupado || !libres.length}>{ocupado ? 'Reservando…' : `Reservar ${p.politicas.tentativaHoras} horas`}</button>
        <p className="mt-3 text-center text-sm text-tinta-2">{libres.length ? 'El equipo recibe las tareas cuando se confirme.' : 'Elige dónde será para poder reservar.'}</p>
        <Aviso aviso={aviso} />
      </aside>
    </form>
  );
}
