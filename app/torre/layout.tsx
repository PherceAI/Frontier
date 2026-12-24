import {Marco} from '@/componentes/marco.tsx';
export {viewport} from '@/componentes/marco.tsx';

export default function MarcoTorre({children}: {children: React.ReactNode}) {
  return <Marco perfiles={['gerencia', 'dueno']} acompana={false}>{children}</Marco>;
}
