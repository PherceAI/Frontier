'use client';

import {MinusIcon, PlusIcon} from './iconos.ts';

/** Un número con − y +. También se puede escribir. */
export function Contador({nombre, valor, alCambiar, min = 0, grande = false}: {nombre: string; valor: number; alCambiar: (n: number) => void; min?: number; grande?: boolean}) {
  const poner = (n: number) => alCambiar(Math.max(min, Math.min(99_999, n)));
  const boton = `boton boton-2 shrink-0 px-0 ${grande ? 'boton-grande w-[3.125rem]' : 'w-11 min-h-11'}`;
  return (
    <span className="flex items-center gap-1.5">
      <button type="button" className={boton} aria-label={`Menos ${nombre.toLowerCase()}`} disabled={valor <= min} onClick={() => poner(valor - 1)}><MinusIcon size={17} weight="bold" aria-hidden /></button>
      <input className={`campo px-1 text-center font-medium ${grande ? 'min-h-[3.125rem] w-20 text-xl' : 'w-14'}`} inputMode="numeric" aria-label={nombre} value={valor || ''} placeholder="0" onFocus={(e) => e.target.select()} onChange={(e) => alCambiar(Math.min(99_999, Number(e.target.value.replace(/\D/g, ''))))} onBlur={() => poner(valor)} />
      <button type="button" className={boton} aria-label={`Más ${nombre.toLowerCase()}`} onClick={() => poner(valor + 1)}><PlusIcon size={17} weight="bold" aria-hidden /></button>
    </span>
  );
}
