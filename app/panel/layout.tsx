import {Marco} from '@/componentes/marco.tsx';
export {viewport} from '@/componentes/marco.tsx';

export default function MarcoPanel({children}: {children: React.ReactNode}) {
  return <Marco perfiles={['gerencia', 'dueno']}>{children}</Marco>;
}
