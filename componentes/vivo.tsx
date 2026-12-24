'use client';

import {useRouter} from 'next/navigation';
import {useEffect} from 'react';

/** Mantiene la pantalla al día: pregunta cada pocos segundos si pasó algo y solo entonces trae los datos. Cada minuto los trae igual, por los relojes. */
export function Vivo({segundos = 4}: {segundos?: number}) {
  const router = useRouter();
  useEffect(() => {
    let marca: string | null = null;
    let traida = Date.now();
    let pidiendo = false;
    const mirar = async (forzar = false) => {
      if (document.visibilityState !== 'visible' || pidiendo) return;
      pidiendo = true;
      try {
        const r = await fetch('/api/vivo', {cache: 'no-store'});
        const nueva = r.ok ? ((await r.json()).marca as string) : null;
        if (r.status === 401 || forzar || (nueva && marca && nueva !== marca) || Date.now() - traida > 60_000) { traida = Date.now(); router.refresh(); }
        if (nueva) marca = nueva;
      } catch { /* Sin señal: se vuelve a intentar en el siguiente paso. */ } finally { pidiendo = false; }
    };
    const alVolver = () => void mirar(true);
    void mirar();
    const id = setInterval(mirar, segundos * 1000);
    document.addEventListener('visibilitychange', alVolver);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', alVolver); };
  }, [router, segundos]);
  return null;
}
