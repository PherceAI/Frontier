import {redirect} from 'next/navigation';
import {INICIO_DE, usuarioActual} from '@/lib/auth/cookies.ts';

export default async function Inicio() {
  const u = await usuarioActual();
  redirect(u ? INICIO_DE[u.perfil] : '/entrar');
}
