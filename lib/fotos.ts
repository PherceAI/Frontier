import {randomUUID} from 'node:crypto';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import {carpetaDatos} from './db/index.ts';
import {ErrorNucleo} from '../nucleo/ctx.ts';

// Las fotos viven fuera de la carpeta pública y se sirven solo con sesión (/api/evidencias/[id]).

const MAX = 5 * 1024 * 1024;
const carpeta = (empresaId: string) => path.join(carpetaDatos(), 'evidencias', empresaId);

/** El tipo sale del contenido, no del nombre ni de lo que diga el navegador. */
function tipoReal(b: Buffer): {ext: string; tipo: string} | null {
  if (b.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return {ext: 'jpg', tipo: 'image/jpeg'};
  if (b.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) return {ext: 'png', tipo: 'image/png'};
  if (b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP') return {ext: 'webp', tipo: 'image/webp'};
  return null;
}

export async function guardarFoto(empresaId: string, f: File) {
  if (f.size > MAX) throw new ErrorNucleo('La foto pesa demasiado. Intenta con otra.');
  const b = Buffer.from(await f.arrayBuffer());
  const t = tipoReal(b);
  if (!t) throw new ErrorNucleo('Ese archivo no es una foto.');
  const archivo = `${randomUUID()}.${t.ext}`;
  await fs.mkdir(carpeta(empresaId), {recursive: true});
  await fs.writeFile(path.join(carpeta(empresaId), archivo), b);
  return {archivo, tipo: t.tipo, bytes: b.length};
}

export const leerFoto = (empresaId: string, archivo: string) => fs.readFile(path.join(carpeta(empresaId), path.basename(archivo)));
export const borrarFoto = (empresaId: string, archivo: string) => fs.rm(path.join(carpeta(empresaId), path.basename(archivo)), {force: true});
