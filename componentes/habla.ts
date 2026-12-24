'use client';

import {useCallback, useEffect, useRef, useState} from 'react';

const RATO_MS = 2600;
const GUARDADO = 'torre:voz';

/** La voz del propio aparato. Solo se ofrece si tiene una en español instalada: nada de lo que dice sale del equipo. */
function vozPropia(): SpeechSynthesisVoice | null {
  if (typeof speechSynthesis === 'undefined') return null;
  const es = speechSynthesis.getVoices().filter((v) => v.localService && v.lang.toLowerCase().startsWith('es'));
  return es.find((v) => /es[-_](ec|mx|us|419)/i.test(v.lang)) ?? es[0] ?? null;
}

/** Torre hablando: mueve su voz en pantalla y, si la persona lo pidió, la dice en voz alta. */
export function usarHabla() {
  const [hablando, setHablando] = useState(false);
  const [hayVoz, setHayVoz] = useState(false);
  const [enVozAlta, setEnVozAlta] = useState(false);
  const calla = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    const ver = () => setHayVoz(vozPropia() !== null);
    ver();
    try { setEnVozAlta(localStorage.getItem(GUARDADO) === 'si'); } catch { /* sin memoria: empieza callada */ }
    if (typeof speechSynthesis === 'undefined') return;
    speechSynthesis.addEventListener('voiceschanged', ver);
    return () => { clearTimeout(calla.current); speechSynthesis.removeEventListener('voiceschanged', ver); speechSynthesis.cancel(); };
  }, []);

  const decir = useCallback((texto: string, alta = enVozAlta) => {
    clearTimeout(calla.current);
    setHablando(true);
    const voz = alta ? vozPropia() : null;
    if (!voz) { calla.current = setTimeout(() => setHablando(false), Math.min(RATO_MS, 500 + texto.length * 28)); return; }
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(texto.replace(/[«»]/g, ''));
    u.voice = voz; u.lang = voz.lang; u.rate = 1.04;
    u.onend = u.onerror = () => setHablando(false);
    speechSynthesis.speak(u);
  }, [enVozAlta]);

  const cambiarVoz = () => {
    const si = !enVozAlta;
    setEnVozAlta(si);
    try { localStorage.setItem(GUARDADO, si ? 'si' : 'no'); } catch { /* no se recuerda, pero funciona */ }
    if (si) decir('Listo. Ahora te hablo en voz alta.', true); else { speechSynthesis.cancel(); setHablando(false); }
  };
  return {hablando, hayVoz, enVozAlta, decir, cambiarVoz};
}
