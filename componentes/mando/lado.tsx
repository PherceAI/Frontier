'use client';

import Link from 'next/link';
import {useState} from 'react';
import {accionRecordar} from '@/app/acciones.ts';
import {Responder} from '@/app/panel/responder.tsx';
import {dinero} from '@/lib/dinero.ts';
import {cuando, faltan, lapso} from '@/lib/fechas.ts';
import {quienLleva} from '@/lib/textos.ts';
import type {Alguien, Luz} from '@/nucleo/consultas.ts';
import type {Mando, Origen, Vuelo} from '@/nucleo/mando.ts';
import type {Clase} from '@/nucleo/reglas.ts';
import {iconoDeArea, IconoArea, tono} from '../area.tsx';
import {Estado} from '../estado.tsx';
import {ArmchairIcon, BellRingingIcon, CameraIcon, CaretRightIcon, HandCoinsIcon, MapPinIcon, PencilSimpleIcon, PhoneCallIcon, UsersIcon, WarningIcon, XIcon, type Icon} from '../iconos.ts';
import {luzDe} from '../luces.tsx';
import {Barra} from '../medidor.tsx';
import {Avatar, Aviso} from '../ui.tsx';
import {usarAccion} from '../usar-accion.ts';
import {BotonEncargar, Encargar, Revisar} from './encargar.tsx';
import {faltante} from './mapa.tsx';
import {dibujoDeClase} from './pista.tsx';
import {dibujoDe} from './simbolo.tsx';

const GRAVE = ['hecha', 'luego', 'activa', 'amarillo', 'naranja', 'rojo'] as const;
const peso = (l: Luz) => GRAVE.indexOf(luzDe(l));

/** Cuánto hay de cuánto se necesita. */
function Conteo({l}: {l: Luz}) {
  if (!l.requerida || l.contada === null) return null;
  return (
    <span className="mt-3 flex items-center gap-3 text-[0.8125rem]">
      <Barra parte={l.contada / l.requerida} color={l.contada < l.requerida ? 'bg-naranja' : 'bg-marca'} className="h-3 flex-1" />
      <span className="font-medium">{l.contada} de {l.requerida}</span>
    </span>
  );
}

function Preguntar({operacionId, area, nombre}: {operacionId: string; area: string; nombre: string}) {
  const {ocupado, aviso, correr} = usarAccion();
  return <><button type="button" className="boton boton-2 boton-chico" disabled={ocupado} onClick={() => correr(() => accionRecordar(operacionId, 'area', area))}><BellRingingIcon size={15} aria-hidden /> {ocupado ? 'Avisando…' : `Avisar a ${nombre}`}</button><Aviso aviso={aviso} /></>;
}

export interface Pendiente {
  id: string;
  /** Alguien pidió ayuda, se pasó la hora, nadie contesta o hay una foto sin mirar. */
  tipo: 'ayuda' | 'tarde' | 'silencio' | 'foto';
  v: Vuelo;
  area: string;
  areaClave: string;
  luces: Luz[];
}

/** Lo que espera a quien coordina, de lo que pasa antes a lo que pasa después. */
/** Se juntan las de una misma persona en la misma situación. */
const deQuien = (l: Luz) => `${l.areaClave}:${l.quien ?? ''}:${l.confirmada}`;

export function pendientesDe(vuelos: Vuelo[]): Pendiente[] {
  const todos = vuelos.flatMap((v) => {
    const una = (tipo: 'ayuda' | 'foto') => (l: Luz): Pendiente => ({id: l.id, tipo, v, area: l.area, areaClave: l.areaClave, luces: [l]});
    const juntas = (tipo: 'tarde' | 'silencio', luces: Luz[]) => [...new Set(luces.map(deQuien))].map((k): Pendiente => {
      const suyas = luces.filter((l) => deQuien(l) === k);
      return {id: `${v.id}:${tipo}:${k}`, tipo, v, area: suyas[0].area, areaClave: suyas[0].areaClave, luces: suyas};
    });
    const mal = v.luces.filter((l) => ['naranja', 'rojo'].includes(luzDe(l)));
    return [
      ...mal.filter((l) => l.estado === 'bloqueada').map(una('ayuda')), ...juntas('tarde', mal.filter((l) => l.estado !== 'bloqueada')),
      ...juntas('silencio', v.luces.filter((l) => l.callada)), ...v.luces.filter((l) => l.porRevisar).map(una('foto')),
    ];
  });
  return todos.sort((a, b) => Math.max(...b.luces.map(peso)) - Math.max(...a.luces.map(peso)) || +a.v.inicio - +b.v.inicio);
}

/** De qué se trata, en una línea. */
function resumen(p: Pendiente): string {
  const [l] = p.luces;
  const que = p.luces.length > 1 ? `${p.luces.length} tareas` : l.titulo;
  if (p.tipo === 'ayuda') return l.motivo ?? l.titulo;
  if (p.tipo === 'foto') return `Mira la foto: ${l.titulo}`;
  if (p.tipo === 'tarde') return p.luces.length > 1 ? `${que} atrasadas` : que;
  return !l.quien ? `Sin encargado: ${que}` : `${l.quien.split(' ')[0]} no ${l.confirmada ? 'responde' : 'confirma'}: ${que}`;
}

const Fila = ({icono, titulo, sub, fin}: {icono: React.ReactNode; titulo: React.ReactNode; sub: React.ReactNode; fin?: React.ReactNode}) => (
  <>{icono}<span className="min-w-0 flex-1"><span className="block truncate font-medium">{titulo}</span><span className="flex min-w-0 gap-1.5 text-[0.8125rem] text-tinta-2">{sub}</span></span>{fin}</>
);
const cuandoEs = (v: Vuelo, ahora: Date) => (v.inicio > ahora ? faltan(v.inicio, ahora) : v.fin > ahora ? 'en curso' : 'terminó');
const DeVuelo = ({v, ahora}: {v: Vuelo; ahora: Date}) => <><span className="truncate">{v.titulo}</span><span className="shrink-0 text-tinta-3">{cuandoEs(v, ahora)}</span></>;

export function Pendientes({lista, vuelos, ayuda, gente, ahora, abierto, abrir}: {lista: Pendiente[]; vuelos: Vuelo[]; ayuda: Mando['ayuda']; gente: Alguien[]; ahora: Date; abierto: string | null; abrir: (p: Pendiente) => void}) {
  /** Lo resuelto sale de la lista: la confirmación se queda arriba. */
  const [dicho, setDicho] = useState<string | null>(null);
  const deuda = vuelos.filter((v) => v.etapa === 'cobrado' && !v.completo);
  const total = lista.length + deuda.length;
  return (
    <div className="hoja overflow-hidden pb-2">
      <h2 className="flex items-center gap-2 px-5 pt-5 pb-2 text-base">Por resolver{total > 0 && <span className="pastilla h-6 bg-naranja-suave px-2 text-naranja-tinta">{total}</span>}</h2>
      <div className={dicho ? 'px-5 pb-2 *:*:mt-1' : ''}><Aviso aviso={dicho ? {ok: true, texto: dicho} : null} /></div>
      {total ? (
        <ul>
          {lista.map((p) => {
            const [l] = p.luces;
            const falta = faltante(l);
            const quien = ayuda.find((a) => a.tareaId === l.id)?.por ?? l.quien;
            const activo = abierto === p.id;
            const luz = p.tipo === 'foto' ? 'amarillo' : luzDe([...p.luces].sort((a, b) => peso(b) - peso(a))[0]);
            return (
              <li key={p.id}>
                <button type="button" onClick={() => { setDicho(null); abrir(p); }} aria-expanded={activo} className="flex w-full items-center gap-3 px-5 py-2.5 text-left transition-colors duration-100 hover:bg-suave">
                  <Fila icono={<IconoArea clave={p.areaClave} />} titulo={<span className="flex items-center gap-1.5">{p.tipo === 'foto' ? <CameraIcon size={15} className="shrink-0 text-amarillo-tinta" aria-hidden /> : <Estado luz={luz} tamano={14} />}<span className="truncate">{resumen(p)}</span></span>} sub={<DeVuelo v={p.v} ahora={ahora} />} fin={quien && <Avatar nombre={quien} className="size-7 text-[0.6875rem]" />} />
                </button>
                {activo && (
                  <div className="entra px-5 pt-2 pb-4">
                    {p.tipo === 'ayuda' ? <><Conteo l={l} /><Responder id={l.id} faltante={falta} atendida={l.atendida} alLograr={setDicho} /></>
                      : p.tipo === 'foto' ? <><p className="text-[0.8125rem] text-tinta-2">La tomó {l.quien}</p><Revisar id={l.id} titulo={l.titulo} fotos={p.v.fotos[l.id] ?? []} alLograr={setDicho} /></>
                      : (
                        <>
                          {p.luces.length > 1 && <ul className="mb-2 grid gap-0.5 text-[0.8125rem]">{p.luces.map((x) => <li key={x.id} className="truncate">{x.titulo}</li>)}</ul>}
                          <p className="text-[0.8125rem] text-tinta-2">{quienLleva(l, ahora)}. {l.venceEn < ahora ? `Venció ${faltan(l.venceEn, ahora)}` : `Vence ${faltan(l.venceEn, ahora)}`}.</p>
                          <Encargar ids={p.luces.map((x) => x.id)} area={p.areaClave} gente={gente} actual={l.quien} alLograr={setDicho} />
                          <div className="mt-3"><Preguntar operacionId={p.v.id} area={p.areaClave} nombre={l.quien && l.confirmada ? l.quien.split(' ')[0] : p.area} /></div>
                        </>
                      )}
                  </div>
                )}
              </li>
            );
          })}
          {deuda.map((v) => (
            <li key={v.id}><Link href={`/panel/eventos/${v.id}`} className="flex items-center gap-3 px-5 py-2.5 transition-colors duration-100 hover:bg-suave">
              <Fila icono={<IconoArea clave="cobranza" />} titulo={`${dinero(v.totalCentavos - v.pagadoCentavos)} por cobrar`} sub={<DeVuelo v={v} ahora={ahora} />} fin={<CaretRightIcon size={14} className="shrink-0 text-tinta-3" aria-hidden />} />
            </Link></li>
          ))}
        </ul>
      ) : <p className="flex items-center gap-2 px-5 py-5 text-tinta-2"><Estado luz="hecha" /> Sin pendientes</p>}
    </div>
  );
}

/** Un área por dentro: quién está y qué tiene entre manos. */
export function DentroDeArea({clave, nombre, enTurno, luces, vuelos, gente, ahora, zona, alCerrar}: {clave: string; nombre: string; enTurno: string[]; luces: Luz[]; vuelos: Vuelo[]; gente: Alguien[]; ahora: Date; zona: string; alCerrar: () => void}) {
  const orden = [...luces].sort((a, b) => peso(b) - peso(a) || +a.venceEn - +b.venceEn);
  const de = (l: Luz) => vuelos.find((v) => v.luces.some((x) => x.id === l.id))!;
  const abierta = orden.find((l) => l.estado !== 'verificada' && l.estado !== 'bloqueada' && l.activaEn <= ahora);
  return (
    <div className="hoja overflow-hidden">
      <div className="flex items-center gap-3 py-4 pr-3 pl-5">
        <IconoArea clave={clave} />
        <div className="min-w-0 flex-1">
          <h2 className="text-base">{nombre}</h2>
          <p className="truncate text-[0.8125rem] text-tinta-2">{enTurno.length ? `En turno: ${enTurno.join(', ')}` : 'Nadie en turno'}</p>
        </div>
        <button type="button" onClick={alCerrar} aria-label={`Cerrar ${nombre}`} className="boton boton-icono"><XIcon size={16} /></button>
      </div>
      {orden.length ? (
        <ul className="divide-y divide-linea border-t border-linea">
          {orden.map((l) => {
            const v = de(l);
            const fotos = v.fotos[l.id] ?? [];
            const abiertaYa = l.estado !== 'verificada' && l.activaEn <= ahora;
            const tarde = l.venceEn < ahora;
            return (
              <li key={l.id} className="px-5 py-3">
                <div className="flex items-center gap-3">
                  <Estado luz={luzDe(l)} avance={l.estado === 'en_proceso' ? 0.5 : 0} />
                  <div className="min-w-0 flex-1">
                    <p className="leading-snug font-medium">{l.estado === 'bloqueada' ? l.motivo : l.titulo}</p>
                    <p className="truncate text-[0.8125rem] text-tinta-2">{l.estado === 'verificada' && l.quien ? `${l.quien}, ` : l.activaEn > ahora ? `Desde ${cuando(l.activaEn, ahora, zona)}, ` : ''}{v.titulo}</p>
                  </div>
                  {abiertaYa && l.estado !== 'bloqueada' && l.quien && <Avatar nombre={l.quien} className={`size-7 text-[0.6875rem] ${l.confirmada ? '' : 'opacity-50'}`} />}
                  {abiertaYa && <span className={`shrink-0 text-[0.8125rem] ${tarde ? 'font-medium text-naranja-tinta' : 'text-tinta-2'}`}>{tarde ? 'Atrasada' : faltan(l.venceEn, ahora)}</span>}
                </div>
                {l.estado === 'bloqueada' && <><Conteo l={l} /><Responder id={l.id} faltante={faltante(l)} atendida={l.atendida} /></>}
                {l.estado !== 'verificada' && l.estado !== 'bloqueada' && (
                  <div className="pl-7">
                    {(abiertaYa || l.quien) && <p className={`text-[0.8125rem] ${l.callada ? 'font-medium text-amarillo-tinta' : 'text-tinta-2'}`}>{quienLleva(l, ahora)}</p>}
                    <BotonEncargar ids={[l.id]} area={clave} gente={gente} actual={l.quien} />
                  </div>
                )}
                {l.porRevisar ? <div className="pl-7"><Revisar id={l.id} titulo={l.titulo} fotos={fotos} /></div> : fotos.length > 0 && <div className="mt-2.5 flex gap-2 pl-7">{fotos.map((f) => (
                  <a key={f} href={`/api/evidencias/${f}`} target="_blank" rel="noreferrer">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`/api/evidencias/${f}`} alt={`Prueba de ${l.titulo}`} className="h-16 rounded-xl border border-linea object-cover" loading="lazy" />
                  </a>
                ))}</div>}
              </li>
            );
          })}
        </ul>
      ) : <p className="border-t border-linea px-5 py-5 text-tinta-2">Sin tareas por ahora.</p>}
      {abierta && <div className="border-t border-linea px-5 py-4"><Preguntar operacionId={de(abierta).id} area={clave} nombre={nombre} /></div>}
    </div>
  );
}

const nombreDe = (i: Origen['items'][number]) => (i.cantidad > 1 ? `${i.cantidad} × ${i.descripcion}` : i.descripcion);

/** Lo acordado con el cliente y lo que cada cosa obliga a hacer. Lo que nadie tiene a cargo se ve de inmediato. */
function Cadena({v, clase, cantidad, alElegirArea}: {v: Vuelo; clase: Clase | undefined; cantidad: string; alElegirArea: (clave: string) => void}) {
  const DeClase = dibujoDeClase(clase);
  return (
    <ul className="grid grid-cols-1 gap-3">
      {v.origenes.map((o) => {
        const luces = v.luces.filter((l) => o.tareaIds.includes(l.id));
        const suelto = !luces.length && v.luces.length > 0;
        const Dibujo = o.tipo === 'item' ? dibujoDe(o.items[0].descripcion) : o.tipo === 'cantidad' ? UsersIcon : o.tipo === 'via' ? HandCoinsIcon : DeClase;
        const texto = o.tipo === 'item' ? o.items.map(nombreDe).join(', ') : o.tipo === 'cantidad' ? `${v.cantidad} ${cantidad.toLowerCase()}` : o.tipo === 'via' ? 'Paga después' : `Todo ${(clase?.nombre ?? '').toLowerCase()}`;
        return (
          <li key={o.clave}>
            <p className="flex min-h-8 items-center gap-2.5 font-medium">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-marca-suave text-marca-2" aria-hidden><Dibujo size={17} /></span><span className="min-w-0 flex-1 leading-snug">{texto}</span>
              {suelto && <span className="pastilla bg-amarillo-suave text-amarillo-tinta"><WarningIcon size={14} aria-hidden /> Sin encargado</span>}
            </p>
            {luces.length > 0 && (
              <ul className="mt-0.5 ml-4">
                {luces.map((l) => {
                  const Area = iconoDeArea(l.areaClave);
                  return (
                    <li key={l.id} className="rama">
                      <button type="button" onClick={() => alElegirArea(l.areaClave)} className="flex min-h-8 w-full items-center gap-2 rounded-xl px-1.5 text-left text-[0.8125rem] transition-colors duration-100 hover:bg-suave [@media(pointer:coarse)]:min-h-11">
                        <Estado luz={luzDe(l)} tamano={14} /><span className="min-w-0 flex-1 truncate">{l.titulo}</span>
                        <span className="flex shrink-0 items-center gap-1.5 text-tinta-2"><span style={tono(l.areaClave)} className="tono text-(--tono)"><Area size={15} aria-hidden /></span>{l.area}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function DentroDeVuelo({v, clase, cantidad, ahora, zona, alElegirArea}: {v: Vuelo; clase: Clase | undefined; cantidad: string; ahora: Date; zona: string; alElegirArea: (clave: string) => void}) {
  const DeClase = dibujoDeClase(clase);
  const datos: [Icon, string][] = [[DeClase, lapso(v.inicio, v.fin, ahora, zona)], [UsersIcon, `${v.cantidad} ${cantidad.toLowerCase()}`]];
  if (v.recursos.length) datos.push([MapPinIcon, v.recursos.join(' y ')]);
  if (v.montaje) datos.push([ArmchairIcon, v.montaje]);
  if (v.contacto) datos.push([PhoneCallIcon, v.contacto]);
  return (
    <div className="hoja overflow-hidden">
      <ul className="grid grid-cols-1 gap-2 px-5 pt-5">{datos.map(([I, t]) => <li key={t} className="flex items-center gap-2.5"><I size={17} className="shrink-0 text-tinta-2" aria-hidden /><span className="first-letter:uppercase">{t}</span></li>)}</ul>
      <div className="p-5">
        <h2 className="mb-2 text-base">Lo acordado</h2>
        {!v.luces.length && <p className="mb-2 text-[0.8125rem] text-tinta-2">Las tareas se reparten solas al confirmar.</p>}
        <Cadena v={v} clase={clase} cantidad={cantidad} alElegirArea={alElegirArea} />
        {v.notas && <p className="mt-4 border-t border-linea pt-3 text-[0.8125rem] whitespace-pre-line text-tinta-2">{v.notas}</p>}
      </div>
      <div className="flex gap-2 border-t border-linea p-4">
        <Link href={`/panel/eventos/${v.id}`} className="boton flex-1">Abrir expediente</Link>
        {v.inicio > ahora && <Link href={`/panel/eventos/${v.id}/cambiar`} className="boton boton-2"><PencilSimpleIcon size={15} aria-hidden /> Cambiar</Link>}
      </div>
    </div>
  );
}
