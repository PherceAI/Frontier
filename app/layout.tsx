import type {Metadata, Viewport} from 'next';
import {Instrument_Sans} from 'next/font/google';
import {Pwa} from '@/componentes/pwa.tsx';
import './globals.css';

const instrument = Instrument_Sans({subsets: ['latin'], variable: '--font-instrument', display: 'swap'});

export const metadata: Metadata = {
  title: {default: 'Torre de Control', template: '%s · Torre de Control'},
  description: 'El coordinador que está pendiente de tu operación: revisa, avisa a tiempo y ayuda a tu equipo.',
  appleWebApp: {capable: true, title: 'Torre', statusBarStyle: 'default'},
  icons: {icon: '/icono-v3.svg', apple: '/apple-touch-icon-v3.png'},
};
export const viewport: Viewport = {themeColor: '#fafafa', width: 'device-width', initialScale: 1, viewportFit: 'cover'};

/** Antes de pintar: si se abrió dentro de la app central, los estilos lo saben y no repiten la cabecera. */
const ARRANQUE = "if (window.parent !== window) document.documentElement.dataset.dentro = ''";

export default function Raiz({children}: {children: React.ReactNode}) {
  return (
    <html lang="es" className={instrument.variable} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{__html: ARRANQUE}} /></head>
      <body className="font-sans">
        {children}
        <Pwa />
      </body>
    </html>
  );
}
