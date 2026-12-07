import type {Metadata, Viewport} from 'next';
import {B612} from 'next/font/google';
import {Pwa} from '@/componentes/pwa.tsx';
import './globals.css';

// B612: la letra que Airbus encargó para sus cabinas. Se lee rápido, en pequeño y con mala luz.
const b612 = B612({subsets: ['latin'], weight: ['400', '700'], variable: '--font-b612', display: 'swap'});

export const metadata: Metadata = {
  title: {default: 'Torre de Control', template: '%s · Torre de Control'},
  description: 'Cada compromiso con su responsable, su hora y su prueba.',
  appleWebApp: {capable: true, title: 'Torre', statusBarStyle: 'default'},
  icons: {icon: '/icono.svg', apple: '/apple-touch-icon.png'},
};
export const viewport: Viewport = {themeColor: '#10233b', width: 'device-width', initialScale: 1};

export default function Raiz({children}: {children: React.ReactNode}) {
  return (
    <html lang="es" className={b612.variable}>
      <body className="font-sans">
        {children}
        <Pwa />
      </body>
    </html>
  );
}
