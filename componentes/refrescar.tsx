'use client';

import {useRouter} from 'next/navigation';
import {useEffect} from 'react';

/** Trae datos nuevos cada cierto tiempo y al volver a la pantalla. No borra lo que la persona esté escribiendo. */
export function Refrescar({segundos}: {segundos: number}) {
  const router = useRouter();
  useEffect(() => {
    const traer = () => document.visibilityState === 'visible' && router.refresh();
    const id = setInterval(traer, segundos * 1000);
    document.addEventListener('visibilitychange', traer);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', traer);
    };
  }, [router, segundos]);
  return null;
}
