import {AudioLines, Armchair, ConciergeBell, Package, ReceiptText, Shapes, Truck, UtensilsCrossed, Warehouse, type LucideIcon} from 'lucide-react';

/** Cada área se reconoce por su ícono y su color. Ninguno es verde, amarillo, naranja ni rojo: esos son del semáforo. */
const APARIENCIA: Record<string, [LucideIcon, string]> = {
  recepcion: [ConciergeBell, 'bg-azul-suave text-azul'],
  cocina: [UtensilsCrossed, 'bg-[#fdebf6] text-[#a81f78]'],
  bodega: [Package, 'bg-[#e2f5fa] text-[#0a6a84]'],
  audio: [AudioLines, 'bg-[#f1ebff] text-[#6633cf]'],
  montaje: [Armchair, 'bg-[#f4eee7] text-[#75563a]'],
  cobranza: [ReceiptText, 'bg-[#e7ecf6] text-[#34446b]'],
  patio: [Warehouse, 'bg-[#e2f5fa] text-[#0a6a84]'],
  despacho: [Truck, 'bg-[#f1ebff] text-[#6633cf]'],
};

export function IconoArea({clave, className = 'size-9 rounded-xl', tamano = 18}: {clave: string; className?: string; tamano?: number}) {
  const [Icono, color] = APARIENCIA[clave] ?? [Shapes, 'bg-azul-suave text-azul'];
  return <span className={`flex shrink-0 items-center justify-center ${color} ${className}`} aria-hidden><Icono size={tamano} strokeWidth={1.9} /></span>;
}
