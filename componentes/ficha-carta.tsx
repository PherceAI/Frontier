'use client';

import {useState} from 'react';
import {aCentavos} from '@/lib/dinero.ts';
import {enCampo} from '@/lib/cotizar.ts';

export interface Ficha {nombre: string; categoria: string | null; precioCentavos: number; porPersona: boolean; incluye: string[]}
export interface Tipo {clave: string; nombre: string; sinonimos: string[]}

const simple = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
/** «Parlante grande» es de audio. Si no lo reconoce, la persona lo elige. */
export const tipoDe = (texto: string, tipos: Tipo[]) => tipos.find((c) => [c.nombre, ...c.sinonimos].some((s) => simple(texto).includes(simple(s))))?.clave ?? null;

/** Escribir algo con su precio: un menú, un micrófono. Sirve al cotizar y para llenar la lista de precios. */
export function FichaCarta({inicial, tipos, menu, esMenu, boton, ocupado = false, recordar = false, alGuardar, alSalir}: {
  inicial?: Partial<Ficha>; tipos: Tipo[]; menu: string; /** Si no se sabe todavía, se pregunta. */ esMenu?: boolean; boton: string; ocupado?: boolean;
  /** Ofrece dejarlo en la lista para la próxima. */ recordar?: boolean; alGuardar: (f: Ficha, recordar: boolean) => void; alSalir: () => void;
}) {
  const [nombre, setNombre] = useState(inicial?.nombre ?? '');
  const [precio, setPrecio] = useState(inicial?.precioCentavos !== undefined ? enCampo(inicial.precioCentavos) : '');
  const [tipo, setTipo] = useState(esMenu ? menu : inicial?.categoria ?? '');
  const [porPersona, setPorPersona] = useState(inicial?.porPersona ?? Boolean(esMenu));
  const [incluye, setIncluye] = useState((inicial?.incluye ?? []).join('\n'));
  const [guarda, setGuarda] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const comida = tipo === menu && Boolean(menu);
  // Va dentro de otra pantalla: no es un <form>, para que Enter no mande lo de afuera.
  const listo = () => {
    const centavos = aCentavos(precio);
    if (!nombre.trim()) return setError('Escribe el nombre.');
    if (centavos === null) return setError('Escribe el precio. Ejemplo: 12,50');
    alGuardar({nombre: nombre.trim(), categoria: tipo || null, precioCentavos: centavos, porPersona, incluye: incluye.split('\n').map((x) => x.trim()).filter(Boolean)}, guarda);
  };
  return (
    <div className="hoja entra grid gap-4 p-4">
      <div><label className="etiqueta" htmlFor="ficha-nombre">Nombre</label>
        <input id="ficha-nombre" className="campo" value={nombre} maxLength={120} autoFocus={!nombre} placeholder={esMenu ? 'Almuerzo ejecutivo' : 'Micrófono inalámbrico'}
          onChange={(e) => { setNombre(e.target.value); if (!esMenu) { const t = tipoDe(e.target.value, tipos); if (t) setTipo(t); } }} /></div>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
        <div><label className="etiqueta" htmlFor="ficha-precio">Precio en dólares</label><input id="ficha-precio" className="campo" inputMode="decimal" value={precio} autoFocus={Boolean(nombre) && !precio} placeholder="12,50" onChange={(e) => setPrecio(e.target.value)} /></div>
        <div className="flex gap-1.5" role="group" aria-label="Cómo se cobra">
          <button type="button" className="pildora min-h-12" aria-pressed={porPersona} onClick={() => setPorPersona(true)}>Por persona</button>
          <button type="button" className="pildora min-h-12" aria-pressed={!porPersona} onClick={() => setPorPersona(false)}>Cada uno</button>
        </div>
      </div>
      {!esMenu && tipos.length > 0 && (
        <div><label className="etiqueta" htmlFor="ficha-tipo">Qué tipo de cosa es</label>
          <select id="ficha-tipo" className="campo" value={tipo} onChange={(e) => setTipo(e.target.value)}><option value="">Otra cosa</option>{tipos.map((c) => <option key={c.clave} value={c.clave}>{c.nombre}</option>)}</select></div>
      )}
      {comida && (
        <div><label className="etiqueta" htmlFor="ficha-incluye">Qué trae, una cosa en cada línea</label>
          <textarea id="ficha-incluye" className="campo min-h-32" value={incluye} maxLength={2000} placeholder={'Entrada: crema de zapallo\nFuerte: pollo al horno con arroz\nPostre: tres leches\nBebida: jugo'} onChange={(e) => setIncluye(e.target.value)} /></div>
      )}
      {recordar && <label className="flex min-h-11 items-center gap-3"><input type="checkbox" checked={guarda} onChange={(e) => setGuarda(e.target.checked)} />Guardarlo en la lista para la próxima</label>}
      {error && <p role="alert" className="text-sm font-medium text-rojo-tinta">{error}</p>}
      <div className="flex gap-2"><button type="button" className="boton flex-1" disabled={ocupado} onClick={listo}>{ocupado ? 'Guardando…' : boton}</button><button type="button" className="boton boton-2" onClick={alSalir}>Cancelar</button></div>
    </div>
  );
}
