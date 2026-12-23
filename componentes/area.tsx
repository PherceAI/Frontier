import {ArmchairIcon, BedIcon, BroomIcon, CallBellIcon, CookingPotIcon, ForkKnifeIcon, HandCoinsIcon, MicrophoneStageIcon, PackageIcon, ShapesIcon, TruckIcon, WarehouseIcon, WashingMachineIcon, WrenchIcon, type Icon} from './iconos.ts';

/** Cada área tiene su ícono y su tono. Todos los tonos son fríos: los cálidos quedan libres para lo que necesita atención. */
const AREA: Record<string, [Icon, number]> = {
  recepcion: [CallBellIcon, 245], habitaciones: [BedIcon, 275], limpieza: [BroomIcon, 200], montaje: [ArmchairIcon, 300], audio: [MicrophoneStageIcon, 325], cocina: [CookingPotIcon, 140],
  restaurante: [ForkKnifeIcon, 345], bodega: [PackageIcon, 118], lavanderia: [WashingMachineIcon, 225], mantenimiento: [WrenchIcon, 260], cobranza: [HandCoinsIcon, 165], patio: [WarehouseIcon, 210], despacho: [TruckIcon, 285],
};
export const iconoDeArea = (clave: string): Icon => AREA[clave]?.[0] ?? ShapesIcon;

/** Un área que el negocio inventó también recibe un tono propio, siempre el mismo. */
export const tono = (clave: string) => ({'--h': AREA[clave]?.[1] ?? 110 + ([...clave].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 997, 7) % 235)}) as React.CSSProperties;

export function IconoArea({clave, className = 'size-9', tamano = 19}: {clave: string; className?: string; tamano?: number}) {
  const Icono = iconoDeArea(clave);
  return <span style={tono(clave)} className={`tono ficha flex shrink-0 items-center justify-center rounded-xl ${className}`} aria-hidden><Icono size={tamano} /></span>;
}
