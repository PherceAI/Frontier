import type {Metadata} from 'next';
import {requerir} from '@/lib/auth/cookies.ts';
import {Cotizar} from './cotizar.tsx';
import {datosParaCotizar} from './datos.ts';

export const metadata: Metadata = {title: 'Cotizar'};

export default async function PaginaCotizar({searchParams}: {searchParams: Promise<{fecha?: string}>}) {
  const ctx = await requerir('gerencia', 'dueno');
  const [datos, {fecha}] = await Promise.all([datosParaCotizar(ctx), searchParams]);
  return <Cotizar {...datos} fecha={typeof fecha === 'string' && /^\d{4}-\d\d-\d\d$/.test(fecha) && fecha >= datos.hoy ? fecha : undefined} />;
}
