'use client';

import {useEffect} from 'react';
import {estaDentro} from './dentro.tsx';

export function Pwa() {
  useEffect(() => {
    if (process.env.NODE_ENV === 'production' && !estaDentro()) navigator.serviceWorker?.register('/sw.js').catch(() => {});
  }, []);
  return null;
}
