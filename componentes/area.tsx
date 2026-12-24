import {ArmchairIcon, BedIcon, BroomIcon, CallBellIcon, CookingPotIcon, ForkKnifeIcon, HandCoinsIcon, MicrophoneStageIcon, PackageIcon, ShapesIcon, TruckIcon, WarehouseIcon, WashingMachineIcon, WrenchIcon, type Icon} from './iconos.ts';

/** Cada área se reconoce por su ícono, no por un color: el color queda libre para lo que necesita atención. */
const AREA: Record<string, Icon> = {
  recepcion: CallBellIcon, habitaciones: BedIcon, limpieza: BroomIcon, montaje: ArmchairIcon, audio: MicrophoneStageIcon, cocina: CookingPotIcon,
  restaurante: ForkKnifeIcon, bodega: PackageIcon, lavanderia: WashingMachineIcon, mantenimiento: WrenchIcon, cobranza: HandCoinsIcon, patio: WarehouseIcon, despacho: TruckIcon,
};
export const iconoDeArea = (clave: string): Icon => AREA[clave] ?? ShapesIcon;

export function IconoArea({clave, className = 'size-9', tamano = 19}: {clave: string; className?: string; tamano?: number}) {
  const Icono = iconoDeArea(clave);
  return <span className={`ficha flex shrink-0 items-center justify-center rounded-lg ${className}`} aria-hidden><Icono size={tamano} /></span>;
}
