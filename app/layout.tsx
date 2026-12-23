import type {Metadata, Viewport} from 'next';
import {Geist} from 'next/font/google';
import {Pwa} from '@/componentes/pwa.tsx';
import './globals.css';

const geist = Geist({subsets: ['latin'], variable: '--font-geist', display: 'swap'});

export const metadata: Metadata = {
  title: {default: 'Torre de Control', template: '%s · Torre de Control'},
  description: 'El coordinador que está pendiente de tu operación: revisa, avisa a tiempo y ayuda a tu equipo.',
  appleWebApp: {capable: true, title: 'Torre', statusBarStyle: 'default'},
  icons: {icon: '/icono.svg', apple: '/apple-touch-icon.png'},
};
export const viewport: Viewport = {themeColor: '#eff3ef', width: 'device-width', initialScale: 1, viewportFit: 'cover'};

export default function Raiz({children}: {children: React.ReactNode}) {
  return (
    <html lang="es" className={geist.variable}>
      <body className="font-sans">
        {children}
        <Pwa />
      </body>
    </html>
  );
}
