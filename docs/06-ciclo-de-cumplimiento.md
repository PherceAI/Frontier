# Cómo la Torre se asegura de que todo se cumpla

Una sola regla: **la Torre pregunta y espera respuesta. Si no llega, insiste; si sigue el silencio, sube.** Un aviso que nadie contesta no cuenta como hecho.

## El ciclo de una tarea

| Paso | Qué dice la Torre | A quién | Qué lo cierra |
|---|---|---|---|
| 1. Pregunta | «Contar vasos, hasta mañana, 18:00» | Al área en turno | «Yo me encargo» |
| 2. Insiste | «¿Quién se encarga?» | Al área | «Yo me encargo» o «No puedo» |
| 3. Sube | «Nadie se ha hecho cargo en Bodega» | A Gerencia | Encargársela a alguien con un toque |
| 4. Sigue | «¿Cómo vas?», en el último tercio del plazo | A quien se hizo cargo | «Voy bien», terminarla o pedir ayuda |
| 5. Comprueba | Contar, confirmar cada punto o tomar una foto | A quien la hace | Las fotos las mira otra persona: «Está bien» o «Falta algo» |
| 6. Releva | «Antes de salir, dejas 2 tareas» | A quien termina su turno | Pasa al área con una nota; si no hay nadie, a Gerencia |
| 7. Pasa lista | «Todo listo» o «falta 1 cosa: … (Luis)» | A Gerencia y al Dueño | Cada cosa que falte |

Gerencia también tiene que contestar. Si alguien pide ayuda y no hay respuesta, la Torre le insiste y luego avisa al Dueño. «Lo estoy viendo» da tiempo y se lo dice a quien espera, pero no apaga el aviso para siempre.

## Órdenes, rutinas y piloto

El mismo ciclo vale para cualquier cosa que se pida, no solo para los eventos.

- **Orden:** la crea Gerencia o Dirección para un área o una persona, o alguien del equipo para otra área. Lleva plazo y, si hace falta, foto, cantidad o pasos.
- **Rutina:** una orden que se repite los días elegidos. Torre la pone sola a su hora. Se puede pausar.
- **Lo que cuentan las otras aplicaciones** («falta el reporte de habitaciones») se convierte en una orden con un toque. Mientras esté abierta, no se vuelve a proponer.
- **Piloto:** apagado, Torre propone a quién encargarle lo que nadie tomó. Encendido, lo encarga ella a quien esté en turno en esa área y tenga menos entre manos. Nunca decide dinero, excepciones ni fotos.

## Tiempos

| Qué | Valor | Dónde |
|---|---|---|
| Espera de cada respuesta | 60 min; 15 min cuando faltan menos de 24 h | `politicas.respuestaMin` |
| Al segundo silencio | Sube a Gerencia | `nucleo/cumplimiento.ts` |
| Noche | De 21:00 a 07:00 solo se llama a quien está en turno, o por algo que empieza en menos de 6 h | `SILENCIO`, `URGE_H` |
| Lo que tocaría decir de noche | Se dice a las 20:00 | `antesDeLaNoche` |
| Plazos que caen de noche | Pasan a las 09:00 si quedan 4 h de margen; si no, a las 20:00 anteriores | `plazoDespierto` |
| Relevo | Lo que vence en 12 h | `RELEVO_H` |
| Corrección de una foto | 2 h desde que suena el aviso, sin pasarse del inicio | `CORRECCION_H` |
| Pasar lista | 1 h antes | `LISTA_H` |

## Lo que está garantizado en la base

- Una tarea «en marcha» siempre tiene a alguien a cargo (`tareas_con_responsable`).
- Solo se revisa la foto de algo terminado (`tareas_por_revisar`).
- Cada paso queda en la bitácora: quién se encargó, quién la movió, quién la aprobó y qué se pidió corregir.
- Repetir una vuelta del vigilante no repite avisos. Si el programa estuvo apagado, al volver avisa primero y reclama después.

## Sin convertirse en policía

- Los avisos del mismo evento se juntan por persona.
- A quien acaba de contestar no se le vuelve a preguntar.
- El cumplimiento se ve por área y como apoyo. No hay lista de mejores y peores.
- Cualquier tarea se puede mover, devolver o terminar directamente; la excepción deja rastro.

## Cómo se comprueba

`tests/jornada.test.mts` vive dos eventos completos minuto a minuto: uno con un equipo real (uno que nunca contesta, uno que se olvida de las pilas, un área vacía, una foto mal hecha, un faltante de vasos) y otro en el que nadie colabora. Con `VER=1` imprime toda la conversación:

```
VER=1 npx tsx --test tests/jornada.test.mts
```

## Supuestos por confirmar

Los tiempos de arriba y los puntos que se confirman en cada tarea (`puntos` en `rubros/hotel-eventos.ts`) son propuestas razonables. Los define quien opera el hotel.

## Límites de hoy

- El aviso suena en el teléfono solo si la persona lo activó y la aplicación está publicada con HTTPS. Mientras tanto se ve dentro de la app. En Equipo se ve a quién le falta.
- No envía mensajes por WhatsApp.
