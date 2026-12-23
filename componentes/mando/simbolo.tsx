import {
  ArmchairIcon, BatteryFullIcon, BedIcon, BowlFoodIcon, BroomIcon, CameraIcon, ChairIcon, CoffeeIcon, CookingPotIcon, ForkKnifeIcon, HandCoinsIcon, HandSoapIcon,
  IdentificationCardIcon, KeyIcon, MicrophoneStageIcon, PhoneCallIcon, ProjectorScreenIcon, ReceiptIcon, RugIcon, ShapesIcon, ShoppingCartIcon,
  ShowerIcon, TowelIcon, UsersThreeIcon, WashingMachineIcon, WineIcon, type Icon,
} from '../iconos.ts';

const simple = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');

// De la palabra al dibujo. Funciona con las reglas que cada negocio escriba: si no reconoce nada, dibuja una pieza neutra.
const DIBUJOS: [RegExp, Icon][] = [
  [/vaso|copa/, WineIcon], [/plato|vajilla/, BowlFoodIcon], [/camarero|mesero/, UsersThreeIcon], [/toalla/, TowelIcon], [/\bkit|jabon|shampoo|amenit/, HandSoapIcon],
  [/\bpilas?\b|bateria/, BatteryFullIcon], [/huespedes|documento/, IdentificationCardIcon], [/llave/, KeyIcon], [/lavar|planchar|lavado/, WashingMachineIcon],
  [/mantel|servilleta/, RugIcon], [/agua|ducha|luces/, ShowerIcon], [/limpi|repas|barrer/, BroomIcon], [/insumo|comprar|compra/, ShoppingCartIcon], [/servicio|cocina/, CookingPotIcon],
  [/coffee|cafe/, CoffeeIcon], [/cubierto|almuerzo|desayuno|cena|menu|bocadito|comida/, ForkKnifeIcon], [/sonido|microfono|amplifica|parlante|audio/, MicrophoneStageIcon],
  [/video|proyector|pantalla|infocus|televisor/, ProjectorScreenIcon], [/montaje|tarima/, ArmchairIcon], [/silla|\bmesas?\b/, ChairIcon], [/sabana|habitacion|cuarto|hospedaje|\bcamas?\b/, BedIcon],
  [/factura/, ReceiptIcon], [/pago|cobr/, HandCoinsIcon], [/cliente|llamar/, PhoneCallIcon], [/\bfoto/, CameraIcon],
];
export const dibujoDe = (texto: string, respaldo: Icon = ShapesIcon): Icon => DIBUJOS.find(([r]) => r.test(simple(texto)))?.[1] ?? respaldo;
