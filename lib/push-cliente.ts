'use client';

import {accionSuscribir} from '@/app/acciones.ts';

// Los avisos de este teléfono. En iPhone solo funcionan con la app agregada a la pantalla de inicio (iOS 16.4 o más).

export type EstadoPush = 'activos' | 'apagados' | 'bloqueados' | 'instalar' | 'no-hay';

const esIphone = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const instalada = () => matchMedia('(display-mode: standalone)').matches || (navigator as {standalone?: boolean}).standalone === true;

const aBytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

async function suscripcion() {
  return (await (await navigator.serviceWorker?.getRegistration())?.pushManager?.getSubscription()) ?? null;
}

export const endpointActual = async () => (await suscripcion().catch(() => null))?.endpoint ?? null;

/** Si este teléfono ya aceptó avisos, los deja a nombre de quien está conectado ahora. */
export async function estadoPush(): Promise<EstadoPush> {
  if (!('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window)) return esIphone() && !instalada() ? 'instalar' : 'no-hay';
  if (Notification.permission === 'denied') return 'bloqueados';
  const s = await suscripcion();
  if (!s || Notification.permission !== 'granted') return 'apagados';
  return (await accionSuscribir(s.toJSON())).ok ? 'activos' : 'apagados';
}

export async function activarPush(): Promise<EstadoPush> {
  const permiso = await Notification.requestPermission();
  if (permiso !== 'granted') return permiso === 'denied' ? 'bloqueados' : 'apagados';
  const registro = await navigator.serviceWorker.register('/sw.js');
  await navigator.serviceWorker.ready;
  const {llave} = await (await fetch('/api/push')).json();
  const s = (await registro.pushManager.getSubscription()) ?? (await registro.pushManager.subscribe({userVisibleOnly: true, applicationServerKey: aBytes(llave)}));
  return (await accionSuscribir(s.toJSON())).ok ? 'activos' : 'apagados';
}
