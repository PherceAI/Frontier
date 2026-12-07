import {Marco} from '@/componentes/marco.tsx';

export default function MarcoTorre({children}: {children: React.ReactNode}) {
  return <Marco perfiles={['dueno']}>{children}</Marco>;
}
