import type {Rubro} from './tipos.ts';

const contar = (clave: string, unidad: string) => ({
  clave,
  area: 'bodega',
  titulo: `Contar ${unidad}`,
  detalle: 'Se necesitan {requerida}. Si faltan, todavía hay tiempo de comprar o alquilar.',
  ancla: 'inicio' as const,
  activaH: -72,
  venceH: -48,
  evidencia: 'numero' as const,
  unidad,
  factor: 1,
  critica: true,
  sensibleA: ['cantidad' as const, 'horario' as const],
});

export const hotelEventos: Rubro = {
  clave: 'hotel-eventos',
  vocabulario: {
    operacion: 'Evento', operaciones: 'Eventos', recurso: 'Salón', recursos: 'Salones', cantidad: 'Personas', montaje: 'Montaje',
  },
  politicas: {
    anticipoPct: 50, tentativaHoras: 48, preparacionMin: 120, retiroMin: 60, zonaCriticaHoras: 24, aprobadores: ['dueno'],
  },
  areas: [
    {clave: 'recepcion', nombre: 'Recepción'},
    {clave: 'cocina', nombre: 'Cocina'},
    {clave: 'bodega', nombre: 'Bodega'},
    {clave: 'audio', nombre: 'Audio y mantenimiento'},
    {clave: 'montaje', nombre: 'Montaje'},
    {clave: 'cobranza', nombre: 'Cobranza'},
  ],
  categorias: [
    {clave: 'audio', nombre: 'Audio', sinonimos: ['micrófono', 'amplificación', 'parlantes', 'sonido']},
    {clave: 'video', nombre: 'Video', sinonimos: ['proyector', 'pantalla', 'infocus', 'televisor']},
    {clave: 'alimentacion', nombre: 'Alimentación', sinonimos: ['coffee break', 'almuerzo', 'cena', 'bocaditos', 'menú']},
    {clave: 'mobiliario', nombre: 'Mobiliario', sinonimos: ['mesas', 'sillas', 'tarima', 'mantelería']},
    {clave: 'otro', nombre: 'Otro', sinonimos: []},
  ],
  recursos: [
    {tipo: 'salon', nombre: 'Salón Cóndor', capacidad: 200},
    {tipo: 'salon', nombre: 'Salón Quinde', capacidad: 80},
    {tipo: 'salon', nombre: 'Terraza', capacidad: 60},
  ],
  reglas: [
    {
      clave: 'menaje',
      nombre: 'Desde 20 personas se cuenta el menaje real',
      condicion: {tipo: 'cantidad', min: 20},
      tareas: [contar('vasos', 'vasos'), contar('platos', 'platos'), contar('cubiertos', 'juegos de cubiertos'), contar('sillas', 'sillas')],
    },
    {
      clave: 'salon',
      nombre: 'Todo evento necesita salón limpio y montado',
      condicion: {tipo: 'siempre'},
      tareas: [
        {
          clave: 'cliente', area: 'recepcion', titulo: 'Confirmar detalles con el cliente',
          detalle: 'Hora de llegada, contacto en sitio y cambios de último momento.',
          ancla: 'inicio', activaH: -24, venceH: -12, evidencia: 'confirmacion', sensibleA: ['horario'],
        },
        {
          clave: 'limpieza', area: 'montaje', titulo: 'Dejar limpio {recurso}', ancla: 'inicio', activaH: -24, venceH: -12,
          evidencia: 'confirmacion', sensibleA: ['horario', 'recursos'],
        },
        {
          clave: 'montaje', area: 'montaje', titulo: 'Montaje final de {recurso}', detalle: '{montaje} para {cantidad} personas.',
          ancla: 'inicio', activaH: -3, venceH: -1, evidencia: 'foto', critica: true,
          sensibleA: ['cantidad', 'horario', 'recursos', 'montaje'],
        },
      ],
    },
    {
      clave: 'audio',
      nombre: 'Si hay audio, se revisan pilas y se prueba en el salón',
      condicion: {tipo: 'item', categoria: 'audio'},
      tareas: [
        {
          clave: 'pilas', area: 'audio', titulo: 'Verificar pilas de repuesto', detalle: '{items}.', ancla: 'inicio',
          activaH: -24, venceH: -12, evidencia: 'confirmacion', critica: true, sensibleA: ['items', 'horario'],
        },
        {
          clave: 'prueba', area: 'audio', titulo: 'Prueba de sonido en {recurso}', detalle: '{items}. Revisa que no haya interferencia.',
          ancla: 'inicio', activaH: -3, venceH: -1, evidencia: 'foto', critica: true, sensibleA: ['items', 'horario', 'recursos'],
        },
      ],
    },
    {
      clave: 'video',
      nombre: 'Si hay video, se prueban equipo y cables',
      condicion: {tipo: 'item', categoria: 'video'},
      tareas: [
        {
          clave: 'equipo', area: 'audio', titulo: 'Probar equipo de video y cables', detalle: '{items}.', ancla: 'inicio',
          activaH: -24, venceH: -12, evidencia: 'confirmacion', sensibleA: ['items', 'horario', 'recursos'],
        },
      ],
    },
    {
      clave: 'cocina',
      nombre: 'Si hay alimentación, cocina asegura insumos y servicio',
      condicion: {tipo: 'item', categoria: 'alimentacion'},
      tareas: [
        {
          clave: 'insumos', area: 'cocina', titulo: 'Asegurar insumos del menú', detalle: '{items} para {cantidad} personas.',
          ancla: 'inicio', activaH: -72, venceH: -48, evidencia: 'confirmacion', critica: true, sensibleA: ['cantidad', 'items', 'horario'],
        },
        {
          clave: 'servicio', area: 'cocina', titulo: 'Servicio listo para salir', detalle: '{items} para {cantidad} personas.',
          ancla: 'inicio', activaH: -3, venceH: -1, evidencia: 'confirmacion', critica: true, sensibleA: ['cantidad', 'items', 'horario'],
        },
      ],
    },
    {
      clave: 'pago-posterior',
      nombre: 'Con pago posterior, se factura y se cobra',
      condicion: {tipo: 'via', via: 'excepcion'},
      tareas: [
        {
          clave: 'factura', area: 'cobranza', titulo: 'Emitir la factura a {cliente}', ancla: 'fin', activaH: 2, venceH: 24,
          evidencia: 'confirmacion', sensibleA: ['horario'],
        },
        {
          clave: 'cobro', area: 'cobranza', titulo: 'Dar seguimiento al pago de {cliente}', ancla: 'fin', activaH: 24, venceH: 72,
          evidencia: 'confirmacion', critica: true, sensibleA: ['horario'],
        },
      ],
    },
  ],
};
