import type {Franja} from './consultas.ts';

// Puro, sin base de datos: también lo usa el navegador.

/** El recorrido de toda operación, como el de un pedido. */
export const ETAPAS = ['apartado', 'preparando', 'listo', 'en_curso', 'cobrado'] as const;
export type Etapa = (typeof ETAPAS)[number];

type ParaEtapa = Pick<Franja, 'estado' | 'inicio' | 'fin' | 'totalCentavos' | 'pagadoCentavos'> & {luces: (Pick<Franja['luces'][number], 'estado' | 'venceEn'> & {porRevisar?: boolean})[]};

/** En qué va ahora mismo. `completo` solo en la última: ya terminó y no se debe nada. */
export function etapaDe(f: ParaEtapa, ahora: Date): {etapa: Etapa; completo: boolean} {
  if (f.estado === 'tentativa') return {etapa: 'apartado', completo: false};
  if (ahora >= f.fin) return {etapa: 'cobrado', completo: f.pagadoCentavos >= f.totalCentavos};
  if (ahora >= f.inicio) return {etapa: 'en_curso', completo: false};
  const previas = f.luces.filter((l) => l.venceEn <= f.inicio);
  return {etapa: previas.length && previas.every((l) => l.estado === 'verificada' && !l.porRevisar) ? 'listo' : 'preparando', completo: false};
}
