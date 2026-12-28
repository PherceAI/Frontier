'use client';

import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {useEffect, useRef, useState} from 'react';
import {accionGuardarEnCarta, accionMes, accionOcupados, accionPrever, accionPublicar, accionReservar} from '@/app/acciones.ts';
import {Contador} from '@/componentes/contador.tsx';
import {FichaCarta, type Ficha, type Tipo} from '@/componentes/ficha-carta.tsx';
import {ArrowLeftIcon, CaretLeftIcon, CaretRightIcon, CheckIcon, PencilSimpleIcon, PlusIcon, XIcon} from '@/componentes/iconos.ts';
import {Mes, mesDe, otroMes} from '@/componentes/mes.tsx';
import {Aviso} from '@/componentes/ui.tsx';
import {usarAccion} from '@/componentes/usar-accion.ts';
import {quienSeEntera} from '@/lib/cambios.ts';
import {alCambiar, anticipoDe, cuantoDe, cuantosDe, enCampo, faltaEn, horasDe, horasDeEstadia, masHoras, nochesDe, nombreDe, pasosDe, totalDe, VACIO, valorDe, vecesDe, type Borrador, type Paso} from '@/lib/cotizar.ts';
import type {ItemVersion} from '@/lib/db/schema.ts';
import {aCentavos, dinero} from '@/lib/dinero.ts';
import {diaCorto, fechaLarga, sumarDias} from '@/lib/fechas.ts';
import type {Clase} from '@/nucleo/reglas.ts';
import type {Efecto} from '@/nucleo/versiones.ts';
import type {Cotiza} from '@/rubros/tipos.ts';

export interface Datos {
  hoy: string;
  clases: Clase[];
  lugar: {uno: string; varios: string};
  cotiza: Cotiza;
  recursos: {id: string; nombre: string; capacidad: number | null}[];
  tipos: Tipo[];
  carta: (Ficha & {id: string})[];
  anticipoPct: number;
  tentativaHoras: number;
  fecha?: string;
  editar?: {id: string; confirmada: boolean; borrador: Borrador};
}

const BORRADOR = 'cotizacion-a-medias';
const largo = (fecha: string) => fechaLarga(new Date(`${fecha}T12:00:00Z`), 'UTC');
const personas = (n: number) => `${n} ${n === 1 ? 'persona' : 'personas'}`;

/** Una pregunta por pantalla. Al final, todo junto para revisar: tocar una línea vuelve a esa pregunta. */
export function Cotizar(p: Datos) {
  const router = useRouter();
  const nuevo = () => ({...VACIO(p.clases[0].clave), fecha: p.fecha ?? ''});
  const [b, setB] = useState<Borrador>(p.editar?.borrador ?? nuevo);
  const [paso, setPaso] = useState<Paso>(p.editar ? 'resumen' : 'que');
  /** Ya vio el resumen: después de cambiar algo vuelve ahí y no repite el camino. */
  const [repasa, setRepasa] = useState(Boolean(p.editar));
  const [falta, setFalta] = useState<string | null>(null);
  const [retomado, setRetomado] = useState(false);
  const [otraCosa, setOtraCosa] = useState(false);
  const pregunta = useRef<HTMLHeadingElement>(null);
  const guardado = useRef(false);
  const {ocupado, aviso, correr, setAviso} = usarAccion();
  const clase = p.clases.find((c) => c.clave === b.clase) ?? p.clases[0];
  const pasos = pasosDe({sinRecurso: Boolean(clase.sinRecurso), conMenu: Boolean(p.cotiza.menu.categoria)});
  const i = pasos.indexOf(paso);
  const poner = (cambio: Partial<Borrador>) => { setFalta(null); setAviso(null); setB((x) => alCambiar(x, cambio, p.cotiza.repite)); };

  // Si el teléfono recarga la página a medio camino, no se pierde lo que ya se llenó. Vive solo en esta pestaña.
  useEffect(() => {
    if (p.editar) return;
    try {
      const x = JSON.parse(sessionStorage.getItem(BORRADOR) ?? 'null') as {b: Borrador; paso: Paso; repasa: boolean} | null;
      if (!x?.b?.titulo) return;
      setB({...x.b, ...(p.fecha && {fecha: p.fecha})}); setPaso(x.paso); setRepasa(x.repasa); setRetomado(true);
    } catch { /* sin memoria en este navegador: se empieza de cero */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (p.editar || guardado.current || !b.titulo) return;
    try { sessionStorage.setItem(BORRADOR, JSON.stringify({b, paso, repasa})); } catch { /* igual se puede cotizar */ }
  }, [b, paso, repasa, p.editar]);
  const olvidar = () => { try { sessionStorage.removeItem(BORRADOR); } catch { /* nada que borrar */ } };

  const ir = (a: Paso) => { setFalta(null); setAviso(null); setPaso(a); if (a === 'resumen') setRepasa(true); requestAnimationFrame(() => { window.scrollTo(0, 0); pregunta.current?.focus({preventScroll: true}); }); };
  const seguir = (con: Borrador = b) => {
    const m = faltaEn(paso, con, {hoy: p.hoy, estadia: Boolean(clase.estadia)});
    if (m) { setFalta(m); return; }
    if (!repasa) { ir(pasos[i + 1]); return; }
    // Al cambiar algo puede faltar otra cosa: un salón que ahora está ocupado, el día en que se van.
    ir(pasos.find((x) => faltaEn(x, con, {hoy: p.hoy, estadia: Boolean(clase.estadia)})) ?? 'resumen');
  };
  const atras = () => (repasa && paso !== 'resumen' ? ir('resumen') : i > 0 ? ir(pasos[i - 1]) : router.push('/panel'));
  /** Un toque que responde la pregunta entera pasa solo a la siguiente. */
  const responder = (cambio: Partial<Borrador>) => { const con = alCambiar(b, cambio, p.cotiza.repite); setB(con); setTimeout(() => seguir(con), 140); };

  // ---------- el día y lo que ya está ocupado ----------
  const [mes, setMes] = useState(mesDe(b.fecha || p.fecha || p.hoy));
  const [enMes, setEnMes] = useState<Record<string, Awaited<ReturnType<typeof accionMes>>>>({});
  useEffect(() => { if (paso === 'dia' && !enMes[mes]) accionMes(mes).then((r) => setEnMes((x) => ({...x, [mes]: r}))).catch(() => {}); }, [paso, mes, enMes]);
  const delDia = (f: string) => (enMes[mesDe(f)] ?? []).filter((x) => x.fecha <= f && x.hasta >= f && !(p.editar && x.titulo === p.editar.borrador.titulo));
  const [ocupados, setOcupados] = useState<{recursoId: string; titulo: string}[] | null>(null);
  const conLugar = !clase.sinRecurso && Boolean(b.fecha && b.desde && b.hasta);
  useEffect(() => {
    if (!conLugar) return;
    let vigente = true;
    setOcupados(null);
    accionOcupados(b.fecha, b.desde, b.hasta, p.editar?.id).then((o) => {
      if (!vigente) return;
      setOcupados(o);
      // El salón elegido dejó de estar libre a esa hora: hay que volver a elegir.
      setB((x) => (x.recursoIds.some((id) => o.some((y) => y.recursoId === id)) ? {...x, recursoIds: x.recursoIds.filter((id) => !o.some((y) => y.recursoId === id))} : x));
    }).catch(() => vigente && setOcupados([]));
    return () => { vigente = false; };
  }, [conLugar, b.fecha, b.desde, b.hasta, p.editar?.id]);
  const total = b.adultos + b.ninos;
  const cabe = (ids: string[]) => p.recursos.filter((r) => ids.includes(r.id)).reduce((s, r) => s + (r.capacidad ?? Infinity), 0);
  const [varios, setVarios] = useState(b.recursoIds.length > 1);
  const mayor = Math.max(0, ...p.recursos.map((r) => r.capacidad ?? Infinity));
  const juntar = varios || total > mayor;

  // ---------- menú y extras ----------
  const [carta, setCarta] = useState(p.carta);
  const [escribe, setEscribe] = useState<Partial<Ficha> | null>(null);
  const [abre, setAbre] = useState<string | null>(null);
  const noches = nochesDe(b);
  const deMenu = (x: {categoria: string | null}) => x.categoria === p.cotiza.menu.categoria;
  const itemsSin = (nombre: string) => b.items.filter((x) => x.descripcion !== nombre);
  const cambiarItem = (nombre: string, cambio: Partial<ItemVersion>) => poner({items: b.items.map((x) => (x.descripcion === nombre ? {...x, ...cambio} : x))});
  const agregar = (f: Ficha) => {
    const item: ItemVersion = {descripcion: f.nombre, cantidad: 1, categoria: f.categoria, precioCentavos: f.precioCentavos, ...(f.porPersona && {porPersona: true}), ...(f.incluye.length && {incluye: f.incluye})};
    const otros = itemsSin(f.nombre);
    const todos = [...otros, item];
    // Al entrar el menú de niños, el de los adultos baja solo.
    poner({items: todos.map((x) => (x === item && x.porPersona ? {...x, cantidad: cuantosDe(x, todos, b)} : x.porPersona && x.cantidad === cuantosDe(x, otros, b) ? {...x, cantidad: cuantosDe(x, todos, b)} : x))});
  };
  const quitar = (nombre: string) => {
    const quedan = itemsSin(nombre);
    poner({items: quedan.map((x) => (x.porPersona && x.cantidad === cuantosDe(x, b.items, b) ? {...x, cantidad: cuantosDe(x, quedan, b)} : x))});
  };
  const escrito = (f: Ficha, recordar: boolean) => {
    agregar(f);
    setEscribe(null);
    if (recordar && !carta.some((c) => c.nombre.toLowerCase() === f.nombre.toLowerCase())) {
      setCarta([...carta, {...f, id: f.nombre}]);
      // Si no se pudo dejar en la lista, la cotización sigue igual: ya tiene su precio.
      accionGuardarEnCarta(f).catch(() => {});
    }
  };

  // ---------- el resumen ----------
  const suma = totalDe(b.items, b.ajusteCentavos ?? 0);
  const [ajusta, setAjusta] = useState<string | null>(null);
  const [motivo, setMotivo] = useState('');
  const [efecto, setEfecto] = useState<{cambios: string[]; areas: Efecto[]; error?: string} | null>(null);
  const editar = p.editar?.id;
  useEffect(() => {
    if (!editar || paso !== 'resumen') return;
    let vigente = true;
    accionPrever(editar, b).then((r) => vigente && setEfecto(r.ok ? r.datos! : {cambios: [], areas: [], error: r.mensaje})).catch(() => {});
    return () => { vigente = false; };
  }, [editar, paso, b]);
  const guardar = () => {
    const mal = pasos.find((x) => faltaEn(x, b, {hoy: p.hoy, estadia: Boolean(clase.estadia)}));
    if (mal) { ir(mal); setFalta(faltaEn(mal, b, {hoy: p.hoy, estadia: Boolean(clase.estadia)})); return; }
    if (p.editar) { correr(() => accionPublicar(p.editar!.id, b, motivo), () => router.push(`/panel/eventos/${p.editar!.id}`)); return; }
    correr(() => accionReservar({...b, titulo: nombreDe(b.titulo, b.cliente)}), (d) => { if (!d) return; guardado.current = true; olvidar(); router.push(`/panel/eventos/${d.id}`); });
  };

  const cartaDe = (menu: boolean) => {
    const ofrecidos = carta.filter((c) => deMenu(c) === menu);
    // Lo ya puesto que no está en la lista también se ve, para poder quitarlo.
    const sueltos = b.items.filter((x) => deMenu(x) === menu && !ofrecidos.some((c) => c.nombre === x.descripcion));
    return [...ofrecidos, ...sueltos.map((x) => ({id: x.descripcion, nombre: x.descripcion, categoria: x.categoria, precioCentavos: x.precioCentavos ?? 0, porPersona: Boolean(x.porPersona), incluye: x.incluye ?? []}))];
  };
  const lista = (menu: boolean) => {
    const ofrecidos = cartaDe(menu);
    const puestos = b.items.filter((x) => deMenu(x) === menu);
    // Con la lista vacía se empieza por lo que este negocio suele pedir: solo falta ponerle precio.
    const ideas = menu ? [] : p.tipos.filter((c) => c.clave !== p.cotiza.menu.categoria).flatMap((c) => c.sinonimos.slice(0, 2).map((s) => ({nombre: s[0].toUpperCase() + s.slice(1), categoria: c.clave}))).filter((s) => !ofrecidos.some((o) => o.nombre.toLowerCase().includes(s.nombre.toLowerCase())));
    return (
      <div className="grid gap-2.5">
        {ofrecidos.map((c) => {
          const it = puestos.find((x) => x.descripcion === c.nombre);
          const incluye = it?.incluye ?? c.incluye;
          return (
            <div key={c.id} className={`rounded-[10px] border bg-papel ${it ? 'border-tinta shadow-[inset_0_0_0_1px_var(--color-tinta)]' : 'border-linea-2'}`}>
              <button type="button" aria-pressed={Boolean(it)} onClick={() => { if (it) quitar(c.nombre); else agregar(c); setAbre(null); }} className="flex w-full items-start gap-3 p-4 text-left">
                <span aria-hidden className={`mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md border ${it ? 'border-tinta bg-tinta text-white' : 'border-linea-2'}`}>{it && <CheckIcon size={15} weight="bold" />}</span>
                <span className="min-w-0 flex-1">
                  <span className="block font-medium break-words">{c.nombre}</span>
                  {incluye.length > 0 && !it && <span className="mt-0.5 line-clamp-2 text-[0.875rem] text-tinta-2">{incluye.join(', ')}</span>}
                </span>
                <span className="shrink-0 text-right font-medium">{c.precioCentavos || it?.precioCentavos !== undefined ? dinero(it?.precioCentavos ?? c.precioCentavos) : ''}{c.porPersona && <span className="block text-[0.8125rem] font-normal text-tinta-2">por persona</span>}</span>
              </button>
              {it && (
                <div className="grid gap-3 border-t border-linea p-4 pt-3">
                  <div className="flex items-center justify-between gap-3"><span>Cuántos</span><Contador nombre={`Cuántos: ${c.nombre}`} valor={it.cantidad} min={1} alCambiar={(n) => cambiarItem(c.nombre, {cantidad: n})} /></div>
                  {noches > 1 && it.categoria && p.cotiza.repite[it.categoria] && <div className="flex items-center justify-between gap-3"><span className="first-letter:uppercase">{p.cotiza.repite[it.categoria]}</span><Contador nombre={`${p.cotiza.repite[it.categoria]}: ${c.nombre}`} valor={it.veces?.n ?? 1} min={1} alCambiar={(n) => cambiarItem(c.nombre, {veces: {n: Math.min(n, noches), de: p.cotiza.repite[it.categoria!]}})} /></div>}
                  {menu && <label className="flex items-center justify-between gap-3"><span>A qué hora se sirve</span><input type="time" className="campo w-32" value={it.hora ?? ''} onChange={(e) => cambiarItem(c.nombre, {hora: e.target.value || undefined})} /></label>}
                  {menu && (abre === c.nombre
                    ? <div><label className="etiqueta" htmlFor="trae">Qué trae, una cosa en cada línea</label><textarea id="trae" className="campo min-h-36" autoFocus defaultValue={incluye.join('\n')} maxLength={2000} onChange={(e) => { const l = e.target.value.split('\n').map((x) => x.trim()).filter(Boolean); cambiarItem(c.nombre, {incluye: l.length ? l : undefined}); }} /></div>
                    : <div className="flex items-start justify-between gap-3">
                        {incluye.length ? <ul className="min-w-0 text-[0.9375rem] text-tinta-2">{incluye.map((x, n) => <li key={n}>{x}</li>)}</ul> : <p className="text-tinta-2">Todavía no dice qué trae.</p>}
                        <button type="button" className="quieto shrink-0" onClick={() => setAbre(c.nombre)}><PencilSimpleIcon size={15} aria-hidden /> Cambiar</button>
                      </div>)}
                </div>
              )}
            </div>
          );
        })}
        {escribe ? <FichaCarta key={escribe.nombre ?? ''} inicial={escribe} tipos={p.tipos.filter((c) => c.clave !== p.cotiza.menu.categoria)} menu={p.cotiza.menu.categoria} esMenu={menu} boton="Agregar" recordar alGuardar={escrito} alSalir={() => setEscribe(null)} /> : (
          <>
            {ideas.length > 0 && ofrecidos.length < 4 && <div className="mt-1 flex flex-wrap gap-2">{ideas.slice(0, 8).map((s) => <button key={s.nombre} type="button" className="pildora" onClick={() => setEscribe(s)}><PlusIcon size={14} aria-hidden />{s.nombre}</button>)}</div>}
            <button type="button" className="boton boton-2 boton-grande" onClick={() => setEscribe({})}><PlusIcon size={17} aria-hidden /> {menu ? 'Escribir otro menú' : 'Escribir otra cosa'}</button>
          </>
        )}
      </div>
    );
  };

  const cuerpo: Record<Paso, {titulo: string; ayuda?: string; boton?: string; ver: () => React.ReactNode}> = {
    que: {titulo: '¿Qué es?', ver: () => p.editar
      ? <div><label className="etiqueta" htmlFor="titulo">Nombre del evento</label><input id="titulo" className="campo" value={b.titulo} maxLength={120} onChange={(e) => poner({titulo: e.target.value})} /></div>
      : <Elegir opciones={p.cotiza.motivos.map((m) => m.texto)} valor={p.cotiza.motivos.find((m) => m.nombre === b.titulo)?.texto ?? b.titulo} otro="Otra cosa" ejemplo="Aniversario de la empresa" anchas alEscribir={setOtraCosa}
          alElegir={(titulo) => { const m = p.cotiza.motivos.find((x) => x.texto === titulo); const c = m?.clase && p.clases.some((x) => x.clave === m.clase) ? m.clase : p.clases[0].clave; const con = {titulo: m?.nombre ?? titulo, clase: c, ...(c !== b.clase && {desde: '', hasta: '', fechaFin: '', recursoIds: []})}; if (m) responder(con); else poner(con); }} />},
    quien: {titulo: '¿Quién es el cliente?', ver: () => (
      <div className="grid gap-5">
        <div><label className="etiqueta" htmlFor="cliente">Nombre o empresa</label><input id="cliente" className="campo" value={b.cliente} maxLength={120} autoComplete="off" autoFocus onChange={(e) => poner({cliente: e.target.value})} /></div>
        <div><label className="etiqueta" htmlFor="contacto">Celular</label><input id="contacto" className="campo" type="tel" value={b.contacto} maxLength={120} autoComplete="off" placeholder="099 123 4567" onChange={(e) => poner({contacto: e.target.value})} /><p className="mt-1.5 text-sm text-tinta-2">Ahí le mandas la cotización por WhatsApp.</p></div>
      </div>
    )},
    dia: {titulo: clase.estadia ? '¿Qué días se quedan?' : '¿Qué día?', ayuda: clase.estadia ? 'Toca el día en que llegan y luego el día en que se van.' : 'El punto dice que ese día ya hay algo.', ver: () => {
      const hay = b.fecha ? delDia(b.fecha) : [];
      const marcas: Record<string, number> = {};
      for (const x of enMes[mes] ?? []) for (let f = x.fecha; f <= x.hasta; f = sumarDias(f, 1)) marcas[f] = (marcas[f] ?? 0) + 1;
      const tocar = (f: string) => {
        if (!clase.estadia) return poner({fecha: f});
        if (b.fecha && !b.fechaFin && f > b.fecha) return poner({fechaFin: f});
        const {desde, hasta} = horasDeEstadia(f);
        poner({fecha: f, fechaFin: '', desde: b.desde || desde, hasta: b.hasta || hasta});
      };
      return (
        <>
          <div className="hoja p-3">
            <Mes mes={mes} hoy={p.hoy} elegido={b.fecha} marcas={marcas}
              antes={<button type="button" className="boton boton-icono" aria-label="Mes anterior" disabled={mes <= mesDe(p.hoy)} onClick={() => setMes(otroMes(mes, -1))}><CaretLeftIcon size={18} /></button>}
              despues={<button type="button" className="boton boton-icono" aria-label="Mes siguiente" onClick={() => setMes(otroMes(mes, 1))}><CaretRightIcon size={18} /></button>}
              dia={(f, props, n) => <button type="button" {...props} data-elegido={f === b.fecha || (clase.estadia && b.fechaFin && f > b.fecha && f <= b.fechaFin) ? true : undefined} aria-pressed={f === b.fecha} disabled={f < p.hoy} onClick={() => tocar(f)}>{n}</button>} />
          </div>
          {b.fecha && (
            <div className="mt-4" aria-live="polite">
              <p className="font-medium first-letter:uppercase">{clase.estadia ? (b.fechaFin ? `${largo(b.fecha)} al ${largo(b.fechaFin)}` : `Llegan el ${largo(b.fecha)}`) : largo(b.fecha)}</p>
              {!clase.estadia && enMes[mesDe(b.fecha)] && (hay.length
                ? <ul className="mt-1 text-tinta-2">{hay.map((x, n) => <li key={n}>Ya hay: {x.horas}, {x.titulo}{x.lugar && `, ${x.lugar}`}{!x.confirmado && ' (sin confirmar)'}</li>)}</ul>
                : <p className="mt-1 text-tinta-2">Está libre todo el día.</p>)}
            </div>
          )}
        </>
      );
    }},
    hora: {titulo: '¿A qué hora?', ver: () => {
      const horas = b.desde && b.hasta ? horasDe(b.desde, b.hasta) : 0;
      const empezar = (desde: string) => poner({desde, hasta: b.desde && b.hasta ? masHoras(desde, horas) : masHoras(desde, 4)});
      return clase.estadia ? (
        <div className="grid grid-cols-2 gap-4">
          <div><label className="etiqueta" htmlFor="desde">Llegan</label><input id="desde" type="time" className="campo" value={b.desde} onChange={(e) => poner({desde: e.target.value})} /></div>
          <div><label className="etiqueta" htmlFor="hasta">Se van</label><input id="hasta" type="time" className="campo" value={b.hasta} onChange={(e) => poner({hasta: e.target.value})} /></div>
        </div>
      ) : (
        <div className="grid gap-7">
          <div>
            <p className="etiqueta">Empieza</p>
            <Hora id="desde" columnas="grid-cols-4" opciones={p.cotiza.horas.map((h) => ({texto: h, hora: h}))} valor={b.desde} alElegir={(h) => (h ? empezar(h) : poner({desde: ''}))} />
          </div>
          {b.desde && (
            <div className="entra">
              <p className="etiqueta">Dura</p>
              <Hora id="hasta" columnas="grid-cols-3" opciones={[2, 3, 4, 6, 8].map((n) => ({texto: `${n} horas`, hora: masHoras(b.desde, n)}))} valor={b.hasta} alElegir={(hasta) => poner({hasta})} />
              {b.hasta && <p className="mt-3 text-lg" aria-live="polite">Termina a las <b>{b.hasta}</b>{b.hasta <= b.desde && ' del día siguiente'}.</p>}
            </div>
          )}
        </div>
      );
    }},
    personas: {titulo: '¿Cuántos vienen?', ver: () => (
      <div className="hoja divide-y divide-linea px-4">
        {([['adultos', 'Adultos'], ['ninos', 'Niños']] as const).map(([k, nombre]) => <div key={k} className="flex items-center justify-between gap-3 py-4"><span className="text-lg">{nombre}</span><Contador nombre={nombre} valor={b[k]} grande alCambiar={(n) => poner({[k]: n})} /></div>)}
        {b.adultos > 0 && b.ninos > 0 && <p className="flex justify-between py-4 font-medium"><span>En total</span><span>{total}</span></p>}
      </div>
    )},
    lugar: {titulo: '¿Dónde será?', ayuda: b.fecha && b.desde ? `${diaCorto(b.fecha)}, ${b.desde} a ${b.hasta}, ${personas(total)}` : undefined, ver: () => (
      <div className="grid gap-2.5">
        {!p.recursos.length && <p className="text-tinta-2">Todavía no hay ninguno. <Link className="enlace" href="/panel/espacios">Agrégalos aquí</Link> y vuelve.</p>}
        {p.recursos.map((r) => {
          const por = ocupados?.find((o) => o.recursoId === r.id);
          const chico = !juntar && r.capacidad !== null && r.capacidad < total;
          const si = b.recursoIds.includes(r.id);
          return (
            <button key={r.id} type="button" aria-pressed={si} disabled={Boolean(por) || chico || !ocupados}
              onClick={() => (juntar ? poner({recursoIds: si ? b.recursoIds.filter((x) => x !== r.id) : [...b.recursoIds, r.id]}) : responder({recursoIds: [r.id]}))}
              className={`flex min-h-16 items-center justify-between gap-3 rounded-[10px] border px-4 py-3 text-left ${por || chico ? 'border-linea bg-suave text-tinta-2' : `bg-papel ${si ? 'border-tinta shadow-[inset_0_0_0_1px_var(--color-tinta)]' : 'border-linea-2 hover:border-apagado'}`}`}>
              <span className="min-w-0"><span className="block font-medium break-words">{r.nombre}</span><span className="block text-[0.875rem] text-tinta-2">{!ocupados ? 'Mirando si está libre…' : por ? `Ocupado: ${por.titulo}` : r.capacidad ? `Entran ${r.capacidad}${chico ? ', no alcanza' : ''}` : 'Libre'}</span></span>
              {si && <CheckIcon size={20} weight="bold" className="shrink-0" aria-hidden />}
            </button>
          );
        })}
        {p.recursos.length > 1 && !juntar && <button type="button" className="quieto justify-self-start" onClick={() => setVarios(true)}>Necesito más de uno</button>}
        {juntar && <p className="text-sm text-tinta-2">{b.recursoIds.length && cabe(b.recursoIds) < total ? `Lo elegido alcanza para ${cabe(b.recursoIds)}. Toca otro más.` : 'Toca todos los que necesites.'}</p>}
      </div>
    )},
    menu: {titulo: p.cotiza.menu.pregunta, boton: b.items.some(deMenu) ? 'Siguiente' : 'Sin comida', ver: () => lista(true)},
    extras: {titulo: '¿Qué más necesitan?', boton: b.items.some((x) => !deMenu(x)) ? 'Siguiente' : 'Nada más', ver: () => lista(false)},
    montaje: {titulo: '¿Cómo lo dejamos?', boton: b.montaje || Object.values(b.detalles).some(Boolean) ? 'Siguiente' : 'Todavía no saben', ver: () => (
      <div className="grid gap-7">
        <div><p className="etiqueta">Mesas y sillas</p><Elegir opciones={p.cotiza.montajes} valor={b.montaje} otro="Otra forma" ejemplo="Mesas de a ocho" alElegir={(montaje) => poner({montaje})} /></div>
        {p.cotiza.detalles.map((d) => <div key={d.nombre}><p className="etiqueta">{d.nombre}</p><Elegir opciones={d.opciones} valor={b.detalles[d.nombre] ?? ''} otro="Otro" ejemplo="Lila con blanco" alElegir={(v) => poner({detalles: {...b.detalles, [d.nombre]: v}})} /></div>)}
      </div>
    )},
    nota: {titulo: '¿Algo que no haya que olvidar?', ayuda: 'Lo leen el equipo y el cliente.', boton: b.notas.trim() ? 'Siguiente' : 'Nada', ver: () => <textarea aria-label="Algo que no haya que olvidar" className="campo min-h-40" value={b.notas} maxLength={2000} placeholder="Una mesa aparte para el pastel" onChange={(e) => poner({notas: e.target.value})} />},
    resumen: {titulo: p.editar ? '¿Qué cambió?' : '¿Está todo bien?', ayuda: p.editar ? 'Toca lo que quieras cambiar.' : 'Toca lo que quieras corregir.', ver: () => {
      const linea = (a: Paso, nombre: string, valor: React.ReactNode) => pasos.includes(a) && (
        <button key={a} type="button" onClick={() => ir(a)} className="flex w-full items-start justify-between gap-3 px-4 py-3 text-left transition-colors duration-100 hover:bg-suave">
          <span className="min-w-0"><span className="block text-[0.8125rem] text-tinta-2">{nombre}</span><span className="block font-medium break-words">{valor || <span className="font-normal text-tinta-3">Sin definir</span>}</span></span>
          <PencilSimpleIcon size={17} className="mt-1 shrink-0 text-tinta-3" aria-hidden />
        </button>
      );
      const [comida, demas] = [b.items.filter(deMenu), b.items.filter((x) => !deMenu(x))];
      const dice = (l: ItemVersion[]) => l.length > 0 && l.map((x) => <span key={x.descripcion} className="block">{cuantoDe(x)}{x.hora && <span className="font-normal text-tinta-2">, {x.hora}</span>}</span>);
      const sinDetalle = !b.items.some((x) => x.precioCentavos !== undefined);
      const ponerAjuste = () => {
        const n = aCentavos(ajusta ?? '');
        if (n === null) { setFalta('Escribe un valor. Ejemplo: 50 o 50,25'); return; }
        poner({ajusteCentavos: n ? (sinDetalle ? n : -n) : null}); setAjusta(null);
      };
      return (
        <div className="grid gap-4">
          <div className="hoja divide-y divide-linea overflow-hidden">
            {linea('que', 'Qué es', p.editar ? b.titulo : nombreDe(b.titulo, b.cliente))}
            {linea('quien', 'Cliente', [b.cliente, b.contacto].filter(Boolean).join(', '))}
            {linea('dia', 'Día', b.fecha && <span className="inline-block first-letter:uppercase">{largo(b.fecha)}{clase.estadia && b.fechaFin && ` al ${largo(b.fechaFin)}`}</span>)}
            {linea('hora', 'Hora', b.desde && b.hasta && `${b.desde} a ${b.hasta}`)}
            {linea('personas', 'Personas', total > 0 && (b.ninos ? `${total}: ${b.adultos} adultos y ${b.ninos} ${b.ninos === 1 ? 'niño' : 'niños'}` : String(total)))}
            {linea('lugar', p.lugar.uno, p.recursos.filter((r) => b.recursoIds.includes(r.id)).map((r) => r.nombre).join(' y '))}
            {linea('menu', 'Comida', dice(comida))}
            {linea('extras', 'Además', dice(demas))}
            {linea('montaje', 'Montaje', [b.montaje, ...Object.entries(b.detalles).filter(([, v]) => v).map(([k, v]) => `${k.toLowerCase()}: ${v}`)].filter(Boolean).join(', '))}
            {linea('nota', 'No olvidar', b.notas.trim() && <span className="whitespace-pre-line">{b.notas}</span>)}
          </div>

          <div className="hoja p-4">
            {b.items.some((x) => x.precioCentavos) && <ul className="mb-3 grid gap-1.5 border-b border-linea pb-3 text-[0.9375rem]">{b.items.filter((x) => x.precioCentavos).map((x) => <li key={x.descripcion} className="flex justify-between gap-4"><span className="min-w-0 text-tinta-2">{x.descripcion}{(x.cantidad > 1 || x.veces) && `, ${[x.cantidad, dinero(x.precioCentavos!), vecesDe(x)].filter(Boolean).join(' × ')}`}</span><span>{dinero(valorDe(x))}</span></li>)}
              {b.ajusteCentavos !== null && <li className="flex justify-between gap-4"><span className="text-tinta-2">{b.ajusteCentavos < 0 ? 'Descuento' : 'Precio acordado'}</span><span>{b.ajusteCentavos < 0 ? '−' : ''}{dinero(Math.abs(b.ajusteCentavos))}</span></li>}</ul>}
            <p className="flex items-baseline justify-between gap-4"><span className="text-lg">Total</span><span className="text-[1.75rem] leading-none font-medium tracking-[-0.03em]">{suma < 0 ? 'Revisa el descuento' : dinero(suma)}</span></p>
            {suma > 0 && !p.editar && <p className="mt-2 text-tinta-2">Se confirma con {dinero(anticipoDe(suma, p.anticipoPct))} de anticipo.</p>}
            {ajusta === null
              ? <button type="button" className="quieto mt-2 -ml-1.5" onClick={() => setAjusta(b.ajusteCentavos ? enCampo(Math.abs(b.ajusteCentavos)) : '')}>{sinDetalle ? (b.ajusteCentavos ? 'Cambiar el precio' : 'Poner el precio') : b.ajusteCentavos ? 'Cambiar el descuento' : 'Hacer un descuento'}</button>
              : <div className="mt-3 flex items-end gap-2"><div className="min-w-0 flex-1"><label className="etiqueta" htmlFor="ajuste">{sinDetalle ? 'Precio de todo' : 'Cuánto le descuentas'}</label><input id="ajuste" className="campo" inputMode="decimal" autoFocus value={ajusta} placeholder={sinDetalle ? '1200' : '50'} onChange={(e) => setAjusta(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && ponerAjuste()} /></div><button type="button" className="boton min-h-12" onClick={ponerAjuste}>Listo</button></div>}
          </div>

          {p.editar && efecto && (efecto.error ? <p role="alert" className="rounded-lg bg-rojo-suave px-4 py-3 font-medium text-rojo-tinta">{efecto.error}</p> : efecto.cambios.length > 0 && (
            <div className="hoja entra p-4">
              <h2 className="text-lg">Lo que cambia</h2>
              <ul className="mt-2 grid gap-1">{efecto.cambios.map((c) => <li key={c}>{c}</li>)}</ul>
              {p.editar.confirmada && <p className="mt-3 border-t border-linea pt-3">{quienSeEntera(efecto.areas)}</p>}
              <label className="etiqueta mt-4" htmlFor="motivo">¿Por qué cambió? (opcional)</label>
              <input id="motivo" className="campo" value={motivo} maxLength={300} onChange={(e) => setMotivo(e.target.value)} />
            </div>
          ))}
        </div>
      );
    }},
  };
  const {titulo, ayuda, boton, ver} = cuerpo[paso];
  const final = paso === 'resumen';
  /** Aquí basta tocar la respuesta: un «Siguiente» sin nada elegido solo confunde. */
  const seTocaSolo = !p.editar && !falta && ((paso === 'que' && !b.titulo && !otraCosa) || (paso === 'lugar' && !juntar && !b.recursoIds.length));
  return (
    <div className="mx-auto flex min-h-[calc(100dvh-5.5rem)] max-w-xl flex-col max-lg:-mb-24 lg:-mb-12">
      <div className="-mx-2 mb-4 flex items-center gap-2">
        <button type="button" className="boton boton-icono" onClick={atras} aria-label={repasa && !final ? 'Volver al resumen' : i ? 'Pregunta anterior' : 'Volver al cuaderno'}><ArrowLeftIcon size={21} /></button>
        {repasa ? <span className="flex-1" /> : <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-gris" role="progressbar" aria-label="Avance" aria-valuemin={0} aria-valuemax={pasos.length - 1} aria-valuenow={i}><span className="block h-full rounded-full bg-tinta transition-[width] duration-300 ease-out" style={{width: `${Math.max(4, (i / (pasos.length - 1)) * 100)}%`}} /></span>}
        <Link href={p.editar ? `/panel/eventos/${p.editar.id}` : '/panel'} onClick={olvidar} className="boton boton-icono" aria-label="Salir sin guardar"><XIcon size={20} /></Link>
      </div>
      <div key={paso} className="entra flex-1">
        <h1 ref={pregunta} tabIndex={-1} className="outline-none">{titulo}</h1>
        {ayuda && <p className="mt-1.5 text-tinta-2 first-letter:uppercase">{ayuda}</p>}
        {retomado && !p.editar && <p className="mt-2 text-tinta-2">Seguimos donde te quedaste. <button type="button" className="enlace min-h-11" onClick={() => { olvidar(); setB(nuevo()); setRepasa(false); setRetomado(false); ir('que'); }}>Empezar de cero</button></p>}
        <div className="mt-6">{ver()}</div>
      </div>
      <div className="sticky bottom-0 z-10 -mx-4 mt-6 border-t border-linea bg-pista px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] empty:hidden sm:-mx-0 sm:px-0">
        {falta && <p role="alert" className="mb-2 font-medium text-rojo-tinta">{falta}</p>}
        {final ? (
          <>
            <button type="button" className="boton boton-marca boton-grande w-full" disabled={ocupado || suma < 0 || Boolean(p.editar && !efecto?.cambios.length)} onClick={guardar}>{ocupado ? 'Guardando…' : p.editar ? (efecto && !efecto.cambios.length && !efecto.error ? 'Nada ha cambiado' : 'Guardar el cambio') : 'Guardar cotización'}</button>
            {!p.editar && <p className="mt-2 text-center text-[0.9375rem] text-tinta-2">{suma > 0 && <><b className="text-tinta">Total {dinero(suma)}</b>. </>}{clase.sinRecurso ? 'Queda guardada' : 'El lugar queda apartado'} {p.tentativaHoras} horas.</p>}
            <Aviso aviso={aviso} />
          </>
        ) : seTocaSolo ? null : <button type="button" className="boton boton-marca boton-grande w-full" onClick={() => seguir()}>{repasa ? 'Listo' : boton ?? 'Siguiente'}</button>}
      </div>
    </div>
  );
}

/** Elegir con un toque o escribir otra cosa. Tocar lo elegido lo quita. */
function Elegir({opciones, valor, otro, ejemplo, anchas = false, alElegir, alEscribir}: {opciones: string[]; valor: string; otro: string; ejemplo: string; anchas?: boolean; alElegir: (v: string) => void; alEscribir?: (si: boolean) => void}) {
  const [escribe, setEscribe] = useState(Boolean(valor) && !opciones.includes(valor));
  const clase = anchas ? 'pildora min-h-14 justify-start px-4 text-left text-base whitespace-normal' : 'pildora text-base';
  return (
    <div>
      <div className={anchas ? 'grid grid-cols-2 gap-2.5' : 'flex flex-wrap gap-2'}>
        {opciones.map((o) => <button key={o} type="button" className={clase} aria-pressed={!escribe && valor === o} onClick={() => { setEscribe(false); alElegir(valor === o && !anchas ? '' : o); }}>{o}</button>)}
        <button type="button" className={clase} aria-pressed={escribe} onClick={() => { setEscribe(!escribe); alEscribir?.(!escribe); alElegir(''); }}>{otro}</button>
      </div>
      {escribe && <input className="campo entra mt-3" aria-label={otro} autoFocus value={valor} maxLength={120} placeholder={ejemplo} onChange={(e) => alElegir(e.target.value)} />}
    </div>
  );
}

/** Una hora de las de siempre con un toque. El reloj sale solo si es otra. */
function Hora({id, opciones, columnas, valor, alElegir}: {id: string; opciones: {texto: string; hora: string}[]; columnas: string; valor: string; alElegir: (h: string) => void}) {
  const [otra, setOtra] = useState(Boolean(valor) && !opciones.some((o) => o.hora === valor));
  const clase = 'pildora min-h-12 justify-center px-1 text-base';
  return (
    <>
      <div className={`grid gap-2 ${columnas}`}>
        {opciones.map((o) => <button key={o.texto} type="button" className={clase} aria-pressed={!otra && valor === o.hora} onClick={() => { setOtra(false); alElegir(o.hora); }}>{o.texto}</button>)}
        <button type="button" className={clase} aria-pressed={otra} onClick={() => setOtra(true)}>Otra</button>
      </div>
      {otra && <input id={id} type="time" aria-label={id === 'desde' ? 'A qué hora empieza' : 'A qué hora termina'} className="campo entra mt-2.5" autoFocus value={valor} onChange={(e) => alElegir(e.target.value)} />}
    </>
  );
}
