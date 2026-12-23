import type {Vocabulario} from '../nucleo/reglas.ts';
import {dinero} from './dinero.ts';
import {diaCorto, fechaLocal, horaLocal, horario, variosDias} from './fechas.ts';

// Los cambios de un expediente, en palabras. Funciona sin IA; en la Fase 3 la IA podrá redactarlo mejor, nunca decidirlo.

export const CAMPOS = ['titulo', 'cliente', 'contacto', 'horario', 'cantidad', 'recursos', 'montaje', 'items', 'total', 'notas'] as const;
export type Campo = (typeof CAMPOS)[number];
export interface Cambio {
  campo: Campo;
  antes: unknown;
  despues: unknown;
}
type Item = {descripcion: string; cantidad: number};

/** «Contar vasos, Contar platos y 2 más» */
export function enumerar(cosas: string[], maximo = 3): string {
  const ver = cosas.length > maximo ? [...cosas.slice(0, maximo - 1), `${cosas.length - maximo + 1} más`] : cosas;
  return new Intl.ListFormat('es', {type: 'conjunction'}).format(ver);
}

export function cambiosEnPalabras(cambios: Cambio[], v: Vocabulario, zona: string): string[] {
  return cambios.flatMap(({campo, antes, despues}) => {
    const de = (nombre: string, f: (x: any) => string = String) => [`${nombre}: ${f(antes)} → ${f(despues)}`];
    const texto = (x: string | null) => x || 'sin definir';
    switch (campo) {
      case 'titulo': return de('Nombre');
      case 'cliente': return de('Cliente');
      case 'contacto': return de('Contacto', texto);
      case 'cantidad': return de(v.cantidad);
      case 'montaje': return de(v.montaje, texto);
      case 'total': return de('Valor', dinero);
      case 'notas': return ['Cambiaron las notas'];
      case 'recursos': return de((despues as string[]).length > 1 ? v.recursos : v.recurso, (x: string[]) => x.join(' y '));
      case 'horario': {
        const tramos = [antes, despues].map((x) => { const h = x as {inicio: string; fin: string}; return {inicio: new Date(h.inicio), fin: new Date(h.fin)}; });
        if (tramos.some((t) => variosDias(t.inicio, t.fin))) {
          const cada = (nombre: string, cual: 'inicio' | 'fin') => {
            const [x, y] = tramos.map((t) => `${diaCorto(fechaLocal(t[cual], zona))}, ${horaLocal(t[cual], zona)}`);
            return x === y ? [] : [`${nombre}: ${x} → ${y}`];
          };
          return [...cada('Llegada', 'inicio'), ...cada('Salida', 'fin')];
        }
        const [a, b] = [antes, despues].map((x) => { const h = x as {inicio: string; fin: string}; return {dia: diaCorto(fechaLocal(new Date(h.inicio), zona)), horas: horario(new Date(h.inicio), new Date(h.fin), zona)}; });
        return [a.dia === b.dia ? `Horario: ${a.horas} → ${b.horas}` : `Fecha: ${a.dia}, ${a.horas} → ${b.dia}, ${b.horas}`];
      }
      case 'items': {
        const [a, b] = [antes as Item[], despues as Item[]];
        const nombre = (i: Item) => (i.cantidad > 1 ? `${i.cantidad} × ${i.descripcion}` : i.descripcion);
        const otro = (lista: Item[], i: Item) => lista.find((x) => x.descripcion === i.descripcion);
        const mas = b.filter((i) => !otro(a, i)).map(nombre);
        const menos = a.filter((i) => !otro(b, i)).map(nombre);
        return [
          ...(mas.length ? [`Se agrega ${enumerar(mas, 9)}`] : []), ...(menos.length ? [`Se quita ${enumerar(menos, 9)}`] : []),
          ...b.filter((i) => otro(a, i) && otro(a, i)!.cantidad !== i.cantidad).map((i) => `${i.descripcion}: ${otro(a, i)!.cantidad} → ${i.cantidad}`),
        ];
      }
    }
  });
}
