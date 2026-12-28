'use client';

import {useState} from 'react';
import {accionGuardarEnCarta, accionQuitarDeCarta} from '@/app/acciones.ts';
import {FichaCarta, type Ficha, type Tipo} from '@/componentes/ficha-carta.tsx';
import {PlusIcon} from '@/componentes/iconos.ts';
import {Aviso} from '@/componentes/ui.tsx';
import {usarAccion} from '@/componentes/usar-accion.ts';
import {dinero} from '@/lib/dinero.ts';

type Fila = Ficha & {id: string};

export function Precios({carta, menu, tipos}: {carta: Fila[]; menu: string; tipos: Tipo[]}) {
  const [abre, setAbre] = useState<string | null>(null);
  const {ocupado, aviso, correr, setAviso} = usarAccion();
  const abrir = (x: string | null) => { setAviso(null); setAbre(x); };
  const parte = (titulo: string, esMenu: boolean, vacio: string) => {
    const suyos = carta.filter((c) => (Boolean(menu) && c.categoria === menu) === esMenu);
    const nuevo = esMenu ? 'menu' : 'otro';
    return (
      <section className="mb-8">
        <h2 className="mb-3 text-xl">{titulo}</h2>
        <div className="grid gap-2.5">
          {!suyos.length && abre !== nuevo && <p className="text-tinta-2">{vacio}</p>}
          {suyos.map((c) => (abre === c.id ? (
            <div key={c.id}>
              <FichaCarta inicial={c} tipos={tipos.filter((t) => t.clave !== menu)} menu={menu} esMenu={esMenu} boton="Guardar" ocupado={ocupado} alSalir={() => abrir(null)} alGuardar={(f) => correr(() => accionGuardarEnCarta({...f, id: c.id}), () => setAbre(null))} />
              <button type="button" className="quieto mt-1 text-rojo-tinta" disabled={ocupado} onClick={() => correr(() => accionQuitarDeCarta(c.id), () => setAbre(null))}>Quitar de la lista</button>
            </div>
          ) : (
            <button key={c.id} type="button" onClick={() => abrir(c.id)} className="hoja flex w-full items-start justify-between gap-4 p-4 text-left transition-colors duration-100 hover:bg-suave" aria-label={`Cambiar ${c.nombre}`}>
              <span className="min-w-0"><span className="block font-medium break-words">{c.nombre}</span>{c.incluye.length > 0 && <span className="mt-0.5 line-clamp-2 text-[0.875rem] text-tinta-2">{c.incluye.join(', ')}</span>}</span>
              <span className="shrink-0 text-right font-medium">{dinero(c.precioCentavos)}<span className="block text-[0.8125rem] font-normal text-tinta-2">{c.porPersona ? 'por persona' : 'cada uno'}</span></span>
            </button>
          )))}
          {abre === nuevo ? <FichaCarta tipos={tipos.filter((t) => t.clave !== menu)} menu={menu} esMenu={esMenu} boton="Agregar" ocupado={ocupado} alSalir={() => abrir(null)} alGuardar={(f) => correr(() => accionGuardarEnCarta(f), () => setAbre(null))} />
            : <button type="button" className="boton boton-2 boton-grande" onClick={() => abrir(nuevo)}><PlusIcon size={17} aria-hidden /> {esMenu ? 'Agregar un menú' : 'Agregar otra cosa'}</button>}
        </div>
      </section>
    );
  };
  return (
    <>
      <Aviso aviso={aviso} />
      {menu && parte('Menús', true, 'Todavía no hay ninguno. También se guardan solos cuando los escribes al cotizar.')}
      {parte(menu ? 'Lo demás' : 'Lista', false, 'Micrófono, proyector, mantelería: lo que cobras aparte.')}
    </>
  );
}
