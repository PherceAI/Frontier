'use client';

import {useEffect, useState} from 'react';

const dos = (n: number) => String(n).padStart(2, '0');

/** Cuenta regresiva viva: «2 días 6 h», «5 h 12 min» o, en la última hora, «42:07». */
export function Cuenta({hasta, ahora, className = ''}: {hasta: Date; ahora: Date; className?: string}) {
  const [t, setT] = useState(ahora.getTime());
  useEffect(() => {
    setT(Date.now());
    const id = setInterval(() => setT(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const s = Math.max(0, Math.floor((hasta.getTime() - t) / 1000));
  const min = Math.floor(s / 60);
  const h = Math.floor(min / 60);
  const partes: [string | number, string][] = h >= 48 ? [[Math.floor(h / 24), 'días'], [h % 24, 'h']] : h ? [[h, 'h'], [dos(min % 60), 'min']] : [[`${dos(min)}:${dos(s % 60)}`, 'min']];
  return (
    <span className={`inline-flex items-baseline gap-[0.16em] font-semibold tracking-[-0.04em] [font-stretch:80%] ${className}`} suppressHydrationWarning>
      {partes.map(([n, u], i) => <span key={u} className={i ? 'ml-[0.12em]' : ''} suppressHydrationWarning>{n}<span className="ml-[0.1em] text-[max(0.36em,0.8125rem)] font-medium tracking-normal opacity-85">{u}</span></span>)}
    </span>
  );
}

/** «Torre revisó hace 20 s». Si pasan 15 minutos sin revisar, lo dice claro. */
export function Revision({en, ahora}: {en: Date | null; ahora: Date}) {
  const [t, setT] = useState(ahora.getTime());
  useEffect(() => {
    setT(Date.now());
    const id = setInterval(() => setT(Date.now()), 5000);
    return () => clearInterval(id);
  }, [en]);
  const s = en ? Math.max(0, Math.round((t - en.getTime()) / 1000)) : Infinity;
  const caida = s > 900;
  return (
    <span className={`inline-flex min-h-9 items-center gap-2.5 rounded-full px-3.5 text-sm font-medium ${caida ? 'bg-rojo text-white' : 'bg-white/10 text-white/90'}`}>
      <span className={`relative size-2 rounded-full ${caida ? 'bg-white' : 'luz bg-[#6ff0b0]'}`} aria-hidden />
      <span suppressHydrationWarning>{caida ? 'Torre no está revisando. Avisa a soporte' : s < 60 ? 'Torre está revisando' : `Torre revisó hace ${Math.floor(s / 60)} min`}</span>
    </span>
  );
}
