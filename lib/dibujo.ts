import type {Luz} from './puntos.ts';

// La seña de la Torre: ondas de radar que salen de la esquina. El destello viaja con ellas hacia afuera.
const ONDAS = 7;

export const LUCES: Luz[] = Array.from({length: ONDAS}, (_, k) => {
  const radio = 34 + k * 34;
  const n = Math.round((radio * Math.PI) / 2 / 9);
  return Array.from({length: n + 1}, (_, i): Luz => {
    const giro = Math.PI + ((i / n) * Math.PI) / 2;
    const haz = Math.exp(-(((i / n - 0.55) / 0.16) ** 2));
    return [292 + radio * Math.cos(giro), 196 + radio * Math.sin(giro), 1.7 + haz * 1.5, 0.35 + haz * 0.65, (k + 0.5) / ONDAS];
  });
}).flat();
