'use client';

import Link from 'next/link';
import {ArrowLeftIcon, PrinterIcon, WhatsappLogoIcon} from '@/componentes/iconos.ts';
import {enlaceWhatsApp} from '@/lib/whatsapp.ts';

/** Mandarla al grupo o imprimirla. No sale en el papel. */
export function Barra({volver, texto}: {volver: string; texto: string}) {
  return (
    <div className="no-papel mb-3 flex items-center gap-2">
      <Link href={volver} className="boton boton-icono -ml-2" aria-label="Volver"><ArrowLeftIcon size={21} /></Link>
      <a href={enlaceWhatsApp(texto)} target="_blank" rel="noopener noreferrer" className="boton boton-marca boton-grande min-w-0 flex-1 px-3"><WhatsappLogoIcon size={20} aria-hidden /> Mandar al grupo</a>
      <button type="button" className="boton boton-2 boton-grande px-3.5" onClick={() => window.print()}><PrinterIcon size={20} aria-hidden /> Imprimir</button>
    </div>
  );
}
