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

/** Lo que se cuenta por huésped cuando llega un grupo. */
const porHuesped = (clave: string, area: string, unidad: string, factor: number) => ({
  clave, area, titulo: `Contar ${unidad}`, detalle: 'Se necesitan {requerida} limpios y listos.', ancla: 'inicio' as const, activaH: -48, venceH: -20,
  evidencia: 'numero' as const, unidad, factor, critica: true, sensibleA: ['cantidad' as const, 'horario' as const],
});

const EVENTO = ['principal'];
const GRUPO = ['grupo'];

const TODOS = [0, 1, 2, 3, 4, 5, 6];

export const hotelEventos: Rubro = {
  clave: 'hotel-eventos',
  vocabulario: {
    operacion: 'Evento', operaciones: 'Eventos', recurso: 'Salón', recursos: 'Salones', cantidad: 'Personas', montaje: 'Montaje',
    clases: [
      {clave: 'principal', nombre: 'Evento', plural: 'Eventos', sugiere: ['audio', 'video', 'alimentacion', 'mobiliario', 'manteleria']},
      {clave: 'grupo', nombre: 'Grupo', plural: 'Grupos', estadia: true, sinRecurso: true, sugiere: ['hospedaje', 'alimentacion', 'audio']},
    ],
  },
  politicas: {
    anticipoPct: 50, tentativaHoras: 48, preparacionMin: 120, retiroMin: 60, zonaCriticaHoras: 24, aprobadores: ['dueno'],
  },
  areas: [
    {clave: 'recepcion', nombre: 'Recepción'},
    {clave: 'habitaciones', nombre: 'Habitaciones'},
    {clave: 'limpieza', nombre: 'Limpieza'},
    {clave: 'montaje', nombre: 'Salones'},
    {clave: 'audio', nombre: 'Audio y video'},
    {clave: 'cocina', nombre: 'Cocina'},
    {clave: 'restaurante', nombre: 'Restaurante'},
    {clave: 'bodega', nombre: 'Bodega'},
    {clave: 'lavanderia', nombre: 'Lavandería'},
    {clave: 'mantenimiento', nombre: 'Mantenimiento'},
    {clave: 'cobranza', nombre: 'Cobranza'},
  ],
  categorias: [
    {clave: 'audio', nombre: 'Audio', sinonimos: ['micrófono', 'amplificación', 'parlantes', 'sonido']},
    {clave: 'video', nombre: 'Video', sinonimos: ['proyector', 'pantalla', 'infocus', 'televisor']},
    {clave: 'alimentacion', nombre: 'Alimentación', sinonimos: ['coffee break', 'almuerzo', 'desayuno', 'cena', 'bocaditos', 'menú']},
    {clave: 'hospedaje', nombre: 'Hospedaje', sinonimos: ['habitación simple', 'habitación doble', 'habitación triple', 'hospedaje']},
    {clave: 'manteleria', nombre: 'Mantelería', sinonimos: ['manteles', 'servilletas', 'mantelería']},
    {clave: 'mobiliario', nombre: 'Mobiliario', sinonimos: ['mesas', 'sillas', 'tarima']},
    {clave: 'otro', nombre: 'Otro', sinonimos: []},
  ],
  puestos: {
    Recepcionista: ['recepcion'], Botones: ['recepcion'], Cocina: ['cocina'], 'Despacho de alimentos': ['cocina'], Mesero: ['restaurante'], Bar: ['restaurante'],
    'Camarera de pisos': ['habitaciones'], 'Limpieza de áreas': ['limpieza'], Lavandería: ['lavanderia'], Bodeguero: ['bodega'], 'Pagos y proveedores': ['cobranza'], Mantenimiento: ['mantenimiento'],
  },
  // Con el `id` que cada aplicación tiene en la app central (allá, Evaluaciones es `examenes`).
  fuentes: {lavanderia: {area: 'lavanderia'}, limpieza: {area: 'limpieza'}, inventario: {area: 'bodega'}, examenes: {area: 'recepcion'}},
  oido: {
    recepcion: ['recepcion', 'recepcionista', 'botones', 'front', 'lobby'], habitaciones: ['habitaciones', 'habitacion', 'cuartos', 'pisos', 'camareras', 'camarera'], limpieza: ['limpieza', 'aseo'],
    montaje: ['salones', 'salon', 'montaje'], audio: ['audio', 'video', 'sonido', 'proyector'], cocina: ['cocina', 'cocinero', 'cocineros', 'chef'], restaurante: ['restaurante', 'meseros', 'mesero', 'bar', 'comedor'],
    bodega: ['bodega', 'bodeguero', 'inventario'], lavanderia: ['lavanderia', 'ropa', 'sabanas', 'toallas'], mantenimiento: ['mantenimiento', 'tecnico', 'reparaciones', 'electricista', 'plomero'], cobranza: ['cobranza', 'pagos', 'proveedores', 'contabilidad'],
  },
  rutinas: [
    {titulo: 'Abrir el restaurante', area: 'restaurante', evidencia: 'confirmacion', puntos: ['Mesas montadas', 'Buffet caliente', 'Café listo'], dias: TODOS, desde: '05:45', hasta: '06:45'},
    {titulo: 'Recorrer las áreas comunes', area: 'limpieza', evidencia: 'confirmacion', puntos: ['Recepción y entrada', 'Baños', 'Pasillos', 'Ascensor'], dias: TODOS, desde: '08:00', hasta: '10:00'},
    {titulo: 'Revisar equipos y fugas', area: 'mantenimiento', evidencia: 'confirmacion', puntos: ['Bombas y tanque', 'Agua caliente', 'Luces de salida'], dias: TODOS, desde: '08:30', hasta: '11:00'},
    {titulo: 'Contar la bodega de alimentos', area: 'bodega', evidencia: 'confirmacion', puntos: [], dias: [1, 4], desde: '09:00', hasta: '12:00'},
    {titulo: 'Entregar la caja del turno', area: 'recepcion', evidencia: 'foto', puntos: [], dias: TODOS, desde: '21:00', hasta: '22:30'},
    {titulo: 'Dejar la cocina limpia y cerrada', area: 'cocina', evidencia: 'foto', puntos: [], dias: TODOS, desde: '21:30', hasta: '23:00'},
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
      condicion: {tipo: 'cantidad', min: 20, clases: EVENTO},
      tareas: [contar('vasos', 'vasos'), contar('platos', 'platos'), contar('cubiertos', 'juegos de cubiertos'), contar('sillas', 'sillas')],
    },
    {
      clave: 'salon',
      nombre: 'Todo evento necesita salón limpio y montado',
      condicion: {tipo: 'siempre', clases: EVENTO},
      tareas: [
        {
          clave: 'cliente', area: 'recepcion', titulo: 'Confirmar detalles con el cliente',
          puntos: ['Hora de llegada', 'Contacto en el sitio', 'Cambios de último momento'],
          ancla: 'inicio', activaH: -24, venceH: -12, evidencia: 'confirmacion', sensibleA: ['horario'],
        },
        {
          clave: 'limpieza', area: 'limpieza', titulo: 'Dejar limpio {recurso}', ancla: 'inicio', activaH: -24, venceH: -12,
          puntos: ['Pisos y ventanas', 'Baños del salón', 'Basura fuera'],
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
          puntos: ['Pilas nuevas puestas', 'Un juego de repuesto aparte', 'Enciende y se oye'],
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
          puntos: ['Enciende y proyecta', 'Cable y adaptador', 'Control con pilas'],
          activaH: -24, venceH: -12, evidencia: 'confirmacion', sensibleA: ['items', 'horario', 'recursos'],
        },
      ],
    },
    {
      clave: 'cocina',
      nombre: 'Si hay alimentación, cocina asegura insumos y el restaurante, camareros',
      condicion: {tipo: 'item', categoria: 'alimentacion'},
      tareas: [
        {
          clave: 'insumos', area: 'cocina', titulo: 'Asegurar insumos del menú', detalle: '{items} para {cantidad} personas.',
          puntos: ['Todo comprado o en bodega', 'Alergias y dietas preguntadas'],
          ancla: 'inicio', activaH: -72, venceH: -48, evidencia: 'confirmacion', critica: true, sensibleA: ['cantidad', 'items', 'horario'],
        },
        {
          clave: 'servicio', area: 'cocina', titulo: 'Servicio listo para salir', detalle: '{items} para {cantidad} personas.',
          puntos: ['Comida lista', 'Vajilla en su sitio', 'Camareros en su puesto'],
          ancla: 'inicio', activaH: -3, venceH: -1, evidencia: 'confirmacion', critica: true, sensibleA: ['cantidad', 'items', 'horario'],
        },
        {
          clave: 'camareros', area: 'restaurante', titulo: 'Asignar camareros', detalle: 'Hacen falta {requerida} para {cantidad} personas: {items}.',
          ancla: 'inicio', activaH: -48, venceH: -24, evidencia: 'numero', unidad: 'camareros', factor: 1 / 15, critica: true, sensibleA: ['cantidad', 'items', 'horario'],
        },
      ],
    },
    {
      clave: 'manteleria',
      nombre: 'Si hay mantelería, lavandería la entrega lista',
      condicion: {tipo: 'item', categoria: 'manteleria'},
      tareas: [
        {
          clave: 'lavar', area: 'lavanderia', titulo: 'Lavar y planchar mantelería', detalle: '{items}.', ancla: 'inicio', activaH: -48, venceH: -20,
          puntos: ['Limpia y planchada', 'Sin manchas ni roturas', 'Entregada en el salón'],
          evidencia: 'confirmacion', critica: true, sensibleA: ['items', 'horario'],
        },
      ],
    },
    {
      clave: 'hospedaje',
      nombre: 'Si se hospedan, se preparan cuartos, blancos y registro',
      condicion: {tipo: 'item', categoria: 'hospedaje'},
      tareas: [
        {
          clave: 'huespedes', area: 'recepcion', titulo: 'Pedir la lista de huéspedes', puntos: ['Nombres y documentos', 'Quién comparte cuarto', 'Cuidados especiales'],
          ancla: 'inicio', activaH: -72, venceH: -24, evidencia: 'confirmacion', critica: true, sensibleA: ['cantidad', 'horario'],
        },
        porHuesped('sabanas', 'lavanderia', 'juegos de sábanas', 1),
        porHuesped('toallas', 'lavanderia', 'toallas', 2),
        porHuesped('kits', 'bodega', 'kits de baño', 1),
        {
          clave: 'revision', area: 'mantenimiento', titulo: 'Probar agua caliente, luces y TV', detalle: 'En los cuartos del grupo: {items}.',
          puntos: ['Agua caliente', 'Luces', 'TV y control'],
          ancla: 'inicio', activaH: -30, venceH: -6, evidencia: 'confirmacion', critica: true, sensibleA: ['items', 'horario'],
        },
        {
          clave: 'cuartos', area: 'habitaciones', titulo: 'Dejar listas las habitaciones', detalle: '{items}.', ancla: 'inicio', activaH: -6, venceH: -1,
          evidencia: 'foto', critica: true, sensibleA: ['items', 'horario'],
        },
        {
          clave: 'llaves', area: 'recepcion', titulo: 'Llaves y registro listos', ancla: 'inicio', activaH: -4, venceH: -0.5, evidencia: 'confirmacion',
          puntos: ['Llaves probadas', 'Hojas de registro impresas'],
          critica: true, sensibleA: ['items', 'horario'],
        },
      ],
    },
    {
      clave: 'bienvenida',
      nombre: 'Todo grupo encuentra limpias las áreas comunes',
      condicion: {tipo: 'siempre', clases: GRUPO},
      tareas: [
        {clave: 'lobby', area: 'limpieza', titulo: 'Repasar lobby y pasillos', puntos: ['Pisos', 'Baños', 'Basura fuera'], ancla: 'inicio', activaH: -5, venceH: -1, evidencia: 'confirmacion', sensibleA: ['horario']},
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
          clave: 'cobro', area: 'cobranza', titulo: 'Dar seguimiento al pago de {cliente}', puntos: ['Cliente contactado', 'Fecha de pago acordada'], ancla: 'fin', activaH: 24, venceH: 72,
          evidencia: 'confirmacion', critica: true, sensibleA: ['horario'],
        },
      ],
    },
  ],
};
