import type {Rubro} from './tipos.ts';

// Existe para demostrar, con pruebas, que el núcleo sirve para otra industria cambiando solo configuración.
export const ferreteria: Rubro = {
  clave: 'ferreteria',
  vocabulario: {
    operacion: 'Entrega', operaciones: 'Entregas', recurso: 'Camión', recursos: 'Camiones', cantidad: 'Quintales', montaje: 'Descarga',
  },
  politicas: {
    anticipoPct: 30, tentativaHoras: 24, preparacionMin: 30, retiroMin: 30, zonaCriticaHoras: 6, aprobadores: ['gerencia'],
  },
  areas: [{clave: 'patio', nombre: 'Patio'}, {clave: 'despacho', nombre: 'Despacho'}],
  categorias: [{clave: 'cemento', nombre: 'Cemento', sinonimos: ['holcim']}, {clave: 'otro', nombre: 'Otro', sinonimos: []}],
  recursos: [{tipo: 'vehiculo', nombre: 'Camión 1', capacidad: 200}],
  reglas: [
    {
      clave: 'stock', nombre: 'Se cuenta el cemento antes de cargar', condicion: {tipo: 'item', categoria: 'cemento'},
      tareas: [{
        clave: 'contar', area: 'patio', titulo: 'Contar quintales de cemento', ancla: 'inicio', activaH: -24, venceH: -12,
        evidencia: 'numero', unidad: 'quintales', factor: 1, critica: true, sensibleA: ['cantidad'],
      }],
    },
    {
      clave: 'carga', nombre: 'Todo camión sale con foto de la carga', condicion: {tipo: 'siempre'},
      tareas: [{clave: 'foto', area: 'despacho', titulo: 'Foto de la carga en {recurso}', ancla: 'inicio', activaH: -2, venceH: -0.5, evidencia: 'foto'}],
    },
  ],
};
