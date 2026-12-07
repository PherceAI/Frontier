import {LogOut} from 'lucide-react';
import {accionSalir} from '@/app/acciones.ts';

export function Salir({claro = false}: {claro?: boolean}) {
  return (
    <form action={accionSalir}>
      <button aria-label="Salir" title="Salir" className={`flex size-11 items-center justify-center rounded-xl transition-colors ${claro ? 'text-white/80 hover:bg-white/10' : 'text-tinta-2 hover:bg-suave hover:text-tinta'}`}>
        <LogOut size={18} strokeWidth={1.8} aria-hidden />
      </button>
    </form>
  );
}
