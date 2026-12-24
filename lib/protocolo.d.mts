export function llaveEn(archivo: string): {privada: string; publica: string};
export function firmar(privada: string, para: string, metodo: string, ruta: string, cuerpo?: string): string;
export function firmaValida(direccion: string, para: string, recibida: unknown, metodo: string, ruta: string, cuerpo?: string): Promise<boolean>;
export function leerPase(direccion: string, app: string, pase: unknown): Promise<{app: string; id: string; nombre: string; rol: string; ir: string} | null>;
