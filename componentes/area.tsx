import {ArmchairIcon, CallBellIcon, ForkKnifeIcon, HandCoinsIcon, MicrophoneStageIcon, PackageIcon, ShapesIcon, TruckIcon, WarehouseIcon, type Icon} from './iconos.ts';

/** Cada área tiene su pieza, como un ícono de teléfono. Ninguna es verde, amarilla, naranja ni roja: esos son del semáforo. */
const APARIENCIA: Record<string, [Icon, string, string]> = {
  recepcion: [CallBellIcon, '#6a97ff', '#1c4ae2'],
  cocina: [ForkKnifeIcon, '#ff86bd', '#cf2c80'],
  bodega: [PackageIcon, '#48cfe8', '#0a7d9f'],
  audio: [MicrophoneStageIcon, '#a891ff', '#5a34dc'],
  montaje: [ArmchairIcon, '#8fa3d2', '#42558f'],
  cobranza: [HandCoinsIcon, '#4b68c4', '#12276a'],
  patio: [WarehouseIcon, '#48cfe8', '#0a7d9f'],
  despacho: [TruckIcon, '#a891ff', '#5a34dc'],
};

export function IconoArea({clave, className = 'size-10', tamano = 21}: {clave: string; className?: string; tamano?: number}) {
  const [Icono, claro, hondo] = APARIENCIA[clave] ?? [ShapesIcon, '#6a97ff', '#1c4ae2'];
  return (
    <span className={`flex shrink-0 items-center justify-center rounded-[32%] text-white ${className}`} aria-hidden
      style={{background: `linear-gradient(160deg, ${claro}, ${hondo})`, boxShadow: `inset 0 1px 0 rgb(255 255 255 / 0.5), inset 0 -1px 0 rgb(0 0 0 / 0.18), 0 7px 12px -6px ${hondo}`}}>
      <Icono size={tamano} weight="fill" />
    </span>
  );
}
