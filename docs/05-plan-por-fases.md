# Entregable 5. Plan por fases

Primero lo que no puede fallar, después lo proactivo y al final la IA. Cada fase deja algo que se puede usar.

## Fase 1. El núcleo confiable

Calendario, confirmación, tareas automáticas, PIN, Mi Turno Hoy y semáforo. Corre en local con datos de demostración.

**Se acepta cuando:**
- 20 reservas simultáneas del mismo salón dejan exactamente una.
- Un evento de 150 personas con micrófono crea solo las tareas de Bodega, Audio, Cocina y Montaje, con sus horas.
- Una excepción aprobada confirma el evento y crea la facturación y el cobro.
- Bodega cuenta 120 de 150 y Gerencia ve «faltan 30» sin que nadie llame.
- Una entrega de ferretería funciona cambiando solo configuración.

## Fase 2. Proactividad y prueba real

Versiones con diff y reconfirmación, vigilante, push, escalamiento, estado del vigilante y despliegue en Coolify con respaldos diarios.

**Se acepta cuando:**
- ✅ Cambiar de 120 a 150 personas pide reconfirmar a Bodega y no molesta a Audio.
- ✅ Reiniciar el servidor no pierde ni duplica avisos.
- ✅ Un respaldo se restaura en una base vacía (`npm run test:postgres`).
- ⏳ El push llega a un Android y a un iPhone reales con la app instalada. Necesita HTTPS: se comprueba al desplegar.
- ⏳ Desplegado en Coolify con respaldo diario. Falta definir servidor y dominio.

**Es la primera versión para un hotel real.** Sugerencia: dos semanas con 3 a 5 eventos, en paralelo a WhatsApp.

## Fase 2b. Eventos y grupos

Todas las áreas del hotel y del restaurante, coordinadas.

- ✅ Eventos y grupos que se hospedan, cada uno con sus propias reglas.
- ✅ Un grupo confirmado reparte tareas a recepción, habitaciones, limpieza, lavandería, cocina, restaurante, bodega y mantenimiento.
- ✅ Tareas de segundo grado: micrófono → pilas y prueba de sonido.
- ✅ Recorrido por etapas, de lo acordado a las tareas, y cobro de cada reserva.
- ⏳ Reglas y áreas reales del hotel: las define la persona. Hoy hay supuestos razonables en `rubros/hotel-eventos.ts`.

## Fase 2c. Comunicación y cumplimiento

La Torre pregunta, espera respuesta, insiste y sube. El ciclo completo está en [06-ciclo-de-cumplimiento.md](06-ciclo-de-cumplimiento.md).

- ✅ Toda tarea tiene una persona que dijo «Yo voy», o Gerencia sabe que falta.
- ✅ Ninguna tarea sin respuesta vence sin que Gerencia lo haya sabido antes.
- ✅ Lo crítico se comprueba punto por punto y las fotos las mira una segunda persona.
- ✅ Cambio de turno con relevo, y lista final una hora antes.
- ✅ Dos eventos completos simulados minuto a minuto (`tests/jornada.test.mts`).
- ⏳ Tiempos de espera y puntos de cada tarea: los confirma la persona.

### Coordinarse entre todos (28 de diciembre de 2026, publicado)

- ✅ «Yo voy», «En un rato» y «No puedo», con una regla: quien dijo que va la tiene hasta que otra persona diga que va.
- ✅ Quien pidió ve en vivo quién lo tiene, y dice si llegó.
- ✅ Si nadie puede, Gerencia ve qué contestó cada persona y decide con un toque.
- ✅ Calendario de eventos para todo el equipo, sin precios.
- ⏳ Probarlo con gente de verdad en sus teléfonos.

## Fase 2d. De la cotización al cobro

El cuaderno, la cotización, la orden de cocina y las tareas salen de los mismos datos.

- ✅ Tanda 1 (publicada el 28 de diciembre de 2026): cuaderno con buscador, cotización con precios, enlace para que el cliente acepte, pagos con comprobante, responsable y orden de pedido sin precios.
- ⏳ Tanda 2: lo que cambió, marcado en la orden; «recibido» de cocina; montaje revisado con foto.
- ⏳ Tanda 3: horario de la semana y reparto según quién trabaja.
- ⏳ Tanda 4: subir la orden en Excel y cierre del evento.

**Se acepta cuando** un evento real recorre todo sin papel aparte y nadie del equipo pregunta cómo se usa.

## Fase 3. IA

Lectura de PDF, Word, imagen y texto; mensajes de copiloto; resúmenes de cambios.

**Se acepta cuando** pasan las pruebas del [entregable 4](04-prompts.md) y, con la clave de IA apagada, todo lo demás sigue funcionando.

## Fase 4. Cierre y autonomía

Cierre del evento con novedades, cobro del saldo, post-mortem (áreas con más bloqueos, fallos repetidos), editor de reglas, RLS y cola sin señal.

**Se acepta cuando** un evento recorre todo el ciclo hasta cobrarse y Gerencia crea una regla nueva sin ayuda técnica.

## Riesgos

| Riesgo | Cómo se reduce |
|---|---|
| El personal no lo adopta | Entrada con PIN, un toque por tarea y avisos que ayudan. Se mide en el piloto: % de tareas cerradas desde el teléfono |
| Demasiados avisos | Uno por hito, horas de silencio y solo al área afectada |
| iPhone sin push | La lista dentro de la app es la fuente principal |
| Reglas mal configuradas | Vista previa de las tareas antes de reservar |
| Datos de clientes en la IA | Clave con facturación y revisión de términos antes de usar documentos reales |

## Lo que falta decidir antes del piloto

1. Nombre comercial y dominio.
2. Hotel piloto: salones, capacidades, áreas y quién cubre cada una.
3. Si Gerencia puede aprobar excepciones hasta cierto monto.
4. Tiempos reales de montaje y desmontaje por salón.
