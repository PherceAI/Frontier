'use client';

import {useSyncExternalStore} from 'react';

const nunca = () => () => {};
/** ¿Se está viendo dentro de la app central? Allá están el botón de salir, el de instalar y los avisos del teléfono. */
export const estaDentro = () => typeof window !== 'undefined' && window.parent !== window;
export const usarDentro = () => useSyncExternalStore(nunca, estaDentro, () => false);
