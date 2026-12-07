import {LogOut} from 'lucide-react';
import {accionSalir} from '@/app/acciones.ts';

export function Salir({claro = false}: {claro?: boolean}) {
  return (
    <form action={accionSalir}>
      <button className={`flex min-h-11 items-center gap-2 rounded-md px-3 text-sm ${claro ? 'text-white/85 hover:bg-white/10' : 'text-tinta-2 hover:bg-[#e3e9ef]'}`}>
        <LogOut size={16} aria-hidden /> Salir
      </button>
    </form>
  );
}
