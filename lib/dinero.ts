/** «1.200,50», «1,200.50» y «1200.5» son lo mismo. Devuelve null si no es un monto. */
export function aCentavos(texto: string): number | null {
  const s = texto.replace(/[$\s]/g, '');
  // El último separador es decimal solo si deja 1 o 2 cifras; los demás separan miles.
  const m = /^(\d+|\d{1,3}(?:([.,])\d{3})(?:\2\d{3})*)(?:[.,](\d{1,2}))?$/.exec(s);
  if (!m) return null;
  return Number(m[1].replace(/[.,]/g, '')) * 100 + Number((m[3] ?? '').padEnd(2, '0'));
}

export function dinero(centavos: number): string {
  const entero = String(Math.floor(centavos / 100)).replace(/\B(?=(\d{3})+$)/g, '.');
  const resto = centavos % 100;
  return `$${entero}${resto ? `,${String(resto).padStart(2, '0')}` : ''}`;
}
