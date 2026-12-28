// Abrir WhatsApp con el texto ya escrito. La persona elige a quién y lo manda ella.

/** «0991234567» → «593991234567». Nulo si no parece un celular de Ecuador ni un número con código de país. */
export function celular(contacto: string | null | undefined): string | null {
  const s = (contacto ?? '').replace(/[\s().-]/g, '');
  const m = /(?:^|\D)(?:\+?593|0)?(9\d{8})(?!\d)/.exec(s);
  if (m) return `593${m[1]}`;
  return /\+([1-9]\d{7,14})(?!\d)/.exec(s)?.[1] ?? null;
}

export const enlaceWhatsApp = (texto: string, contacto?: string | null) => `https://wa.me/${celular(contacto) ?? ''}?text=${encodeURIComponent(texto)}`;
