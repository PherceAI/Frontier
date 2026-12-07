import type {Metadata, Viewport} from 'next';
import {Instrument_Sans} from 'next/font/google';
import {Pwa} from '@/componentes/pwa.tsx';
import './globals.css';

const instrument = Instrument_Sans({subsets: ['latin'], variable: '--font-instrument', display: 'swap'});

export const metadata: Metadata = {
  title: {default: 'Torre de Control', template: '%s · Torre de Control'},
  description: 'Cada compromiso con su responsable, su hora y su prueba.',
  appleWebApp: {capable: true, title: 'Torre', statusBarStyle: 'default'},
  icons: {icon: '/icono.svg', apple: '/apple-touch-icon.png'},
};
export const viewport: Viewport = {themeColor: '#f3f6fc', width: 'device-width', initialScale: 1, viewportFit: 'cover'};

export default function Raiz({children}: {children: React.ReactNode}) {
  return (
    <html lang="es" className={instrument.variable}>
      <body className="font-sans">
        {children}
        <Pwa />
      </body>
    </html>
  );
}
