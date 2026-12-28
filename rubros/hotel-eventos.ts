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

const LLENO = {de: 'lavanderia.habitaciones' as const, corte: 'mitad' as const, alto: 'Los días con más habitaciones ocupadas', bajo: 'los demás días'};
const CON_EVENTO = {de: 'torre.eventos' as const, corte: 'hay' as const, alto: 'Los días con evento', bajo: 'los días sin evento'};
const SIN_LAVAR = {de: 'lavanderia.quedo' as const, unidad: 'prendas', mejor: 'menos' as const, dice: 'quedan {n} sin lavar'};
const LIMPIEZA = {de: 'limpieza.completos' as const, entre: 'limpieza.turnos' as const, unidad: '%', mejor: 'mas' as const, dice: 'Limpieza completa a tiempo el {n} de sus turnos'};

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
  cotiza: {
    motivos: [
      {texto: 'Boda'}, {texto: 'Cumpleaños'}, {texto: 'Bautizo'}, {texto: 'Graduación'}, {texto: 'Almuerzo'}, {texto: 'Cena'}, {texto: 'Reunión'}, {texto: 'Capacitación'}, {texto: 'Congreso'},
      {texto: 'Grupo que se hospeda', nombre: 'Grupo', clase: 'grupo'},
    ],
    menu: {categoria: 'alimentacion', pregunta: '¿Qué van a comer?'},
    horas: ['08:00', '10:00', '13:00', '16:00', '19:00', '20:00'],
    montajes: ['Mesas redondas', 'En U', 'Auditorio', 'Escuela', 'Mesa imperial', 'De pie'],
    detalles: [{nombre: 'Color de listones', opciones: ['Blanco', 'Dorado', 'Amarillo', 'Azul', 'Rojo', 'Vino', 'Verde', 'Rosado', 'Negro']}],
    repite: {hospedaje: 'noches', alimentacion: 'días'},
  },
  mapa: {
    areas: {
      recepcion: ['recepcion', 'cobranza'], restaurante: ['restaurante'], cocina: ['cocina'], lavanderia: ['lavanderia'], bodega: ['bodega'], cuartos: ['habitaciones', 'limpieza'],
    },
    objetos: {
      'menaje.sillas': {objeto: 'sillas', nombre: 'Sillas'}, 'menaje.vasos': {objeto: 'vasos', nombre: 'Vasos'}, 'menaje.platos': {objeto: 'platos', nombre: 'Platos'},
      'menaje.cubiertos': {objeto: 'cubiertos', nombre: 'Cubiertos'}, 'manteleria.lavar': {objeto: 'manteles', nombre: 'Manteles'}, 'audio.prueba': {objeto: 'sonido', nombre: 'Prueba de sonido'},
      'audio.pilas': {objeto: 'microfono', nombre: 'Micrófono'}, 'video.equipo': {objeto: 'pantalla', nombre: 'Pantalla y proyector'}, 'salon.montaje': {objeto: 'adornos', nombre: 'Montaje final'},
      'cocina.servicio': {objeto: 'comida', nombre: 'Comida'},
    },
    montajes: {'Mesas redondas': 'redondas', Banquete: 'redondas', 'En U': 'u', Auditorio: 'auditorio', Escuela: 'escuela', 'Mesa imperial': 'imperial', 'De pie': 'pie'},
    lazos: {
      detalle: 'Color de listones',
      colores: {Blanco: '#ffffff', Dorado: '#d9a034', Amarillo: '#f2c230', Azul: '#2f5fc4', Rojo: '#c22f2f', Vino: '#7a1f35', Verde: '#3f7d4e', Rosado: '#e59ab0', Negro: '#26241f'},
    },
  },
  puestos: {
    Recepcionista: ['recepcion'], Botones: ['recepcion'], Cocina: ['cocina'], 'Despacho de alimentos': ['cocina'], Mesero: ['restaurante'], Bar: ['restaurante'],
    'Camarera de pisos': ['habitaciones'], 'Limpieza de áreas': ['limpieza'], Lavandería: ['lavanderia'], Bodeguero: ['bodega'], 'Pagos y proveedores': ['cobranza'], Mantenimiento: ['mantenimiento'],
  },
  // Con el `id` que cada aplicación tiene en la app central (allá, Evaluaciones es `examenes`).
  fuentes: {lavanderia: {area: 'lavanderia'}, limpieza: {area: 'limpieza'}, inventario: {area: 'bodega'}, examenes: {area: 'recepcion'}},
  cruces: [
    {
      clave: 'ropa-por-habitacion', titulo: 'Ropa por habitación ocupada', tipo: 'cambio', area: 'lavanderia', orden: 'Revisar por qué cambió la ropa por habitación',
      mira: {de: 'lavanderia.bajo', entre: 'lavanderia.habitaciones', unidad: 'prendas'},
      si: {sube: 'Puede que se cambie ropa que no hace falta, o que una bajada esté anotada dos veces.', baja: 'Puede que falte anotar alguna bajada.'},
    },
    {
      clave: 'prendas-por-ciclo', titulo: 'Prendas por ciclo de lavado', tipo: 'cambio', area: 'lavanderia', orden: 'Revisar con cuánta ropa salen las lavadoras',
      mira: {de: 'lavanderia.lavado', entre: 'lavanderia.ciclos', unidad: 'prendas', mejor: 'mas'},
      si: {sube: 'Cada ciclo rinde más. Cuida que no vayan sobrecargadas.', baja: 'Las lavadoras salen con menos ropa: más agua, jabón y horas para lavar lo mismo.'},
    },
    {
      clave: 'sin-lavar', titulo: 'Ropa que queda sin lavar', tipo: 'cambio', area: 'lavanderia', orden: 'Ver por qué se junta ropa sin lavar', mira: SIN_LAVAR,
      si: {sube: 'Se está juntando de un día para otro. Si sigue así, un día lleno puede quedarse sin ropa limpia.', baja: 'Lavandería está cerrando el día con menos ropa pendiente.'},
    },
    {
      clave: 'turnos-limpieza', titulo: 'Turnos de Limpieza completos y a tiempo', tipo: 'cambio', area: 'limpieza', orden: 'Ver por qué quedan turnos de Limpieza sin completar', mira: LIMPIEZA,
      si: {sube: 'Se están cumpliendo mejor los turnos.', baja: 'Quedan más turnos sin entregar o incompletos. Mira si le falta gente a algún turno.'},
    },
    {
      clave: 'lleno-lavanderia', titulo: 'Hotel lleno y ropa sin lavar', tipo: 'juntos', area: 'lavanderia', orden: 'Preparar un ciclo más para los días llenos', cuando: LLENO, mira: SIN_LAVAR,
      si: {sube: 'Cuando el hotel se llena, Lavandería no alcanza. Un ciclo más o una persona más esos días evita que se junte.'},
    },
    {
      clave: 'lleno-limpieza', titulo: 'Hotel lleno y turnos de Limpieza', tipo: 'juntos', area: 'limpieza', orden: 'Reforzar Limpieza los días llenos', cuando: LLENO, mira: LIMPIEZA,
      si: {baja: 'Cuando el hotel se llena, Limpieza no alcanza a cumplir. Conviene reforzar esos días.'},
    },
    {
      clave: 'evento-ropa', titulo: 'Eventos y ropa que baja', tipo: 'juntos', area: 'lavanderia', orden: 'Preparar Lavandería para los días con evento', cuando: CON_EVENTO,
      mira: {de: 'lavanderia.bajo', unidad: 'prendas', dice: 'bajan {n}'},
      si: {sube: 'Los eventos traen más ropa. Lavandería puede prepararse desde que se confirma la reserva.'},
    },
    {
      clave: 'evento-limpieza', titulo: 'Eventos y turnos de Limpieza', tipo: 'juntos', area: 'limpieza', orden: 'Reforzar Limpieza los días con evento', cuando: CON_EVENTO, mira: LIMPIEZA,
      si: {baja: 'Los días con evento quedan turnos de Limpieza sin cumplir. Conviene reforzarlos.'},
    },
    {
      clave: 'gasto-por-habitacion', titulo: 'Lo que se saca de bodega por habitación ocupada', tipo: 'cambio', area: 'bodega', orden: 'Revisar qué se está sacando para las habitaciones',
      mira: {de: 'inventario.hotel', entre: 'lavanderia.habitaciones', unidad: '$', mejor: 'menos'},
      si: {sube: 'Se saca más para las mismas habitaciones. Mira si algún producto subió de precio, si se lleva de más o si se anotó algo del restaurante como del hotel.', baja: 'Se saca menos para las mismas habitaciones. Si nada cambió, mira que no falte anotar salidas.'},
    },
    {
      clave: 'evento-cocina', titulo: 'Eventos y lo que usa el restaurante', tipo: 'juntos', area: 'cocina', orden: 'Preparar las compras para los días con evento', cuando: CON_EVENTO,
      mira: {de: 'inventario.restaurante', unidad: '$', dice: 'se usan {n} de la bodega'},
      si: {sube: 'Esa diferencia es parte de lo que cuesta un evento. Sirve para ponerle precio y para comprar desde que se confirma la reserva.'},
    },
    {
      clave: 'perdidas', titulo: 'Lo que se bota o falta al contar', tipo: 'cambio', area: 'bodega', orden: 'Ver por qué se está perdiendo producto', mira: {de: 'inventario.perdido', unidad: '$', mejor: 'menos'},
      si: {sube: 'Se está perdiendo más producto. Mira qué se venció, qué se dañó y si se compra de más.', baja: 'Se está perdiendo menos producto que antes.'},
    },
    {
      clave: 'sin-anotar', titulo: 'Entradas a bodega sin anotar', tipo: 'cambio', area: 'bodega', orden: 'Recordar al equipo que se anota todo lo que sale', mira: {de: 'inventario.sinanotar', unidad: 'entradas', mejor: 'menos'},
      si: {sube: 'Se está entrando a la bodega sin anotar lo que se saca. Al contar, eso aparece como si se hubiera perdido.', baja: 'El equipo está anotando mejor lo que saca.'},
    },
  ],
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
