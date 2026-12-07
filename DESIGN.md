# Sistema visual de Torre de Control

Una cabina de noche para lo que está vivo y hojas blancas para lo que se hace. Misma familia que Vela, Pragma y Pherce.
Los valores viven en `app/globals.css`; este archivo explica cómo usarlos.

## Cada pantalla responde una pregunta

| Quién | Su pregunta | Cómo se responde |
|---|---|---|
| Dueño (`/torre`) | ¿Tengo que preocuparme? | Una frase, la cuenta regresiva de lo próximo y lo que espera su decisión |
| Gerencia (`/panel`) | ¿A quién destrabo primero? | La línea de 72 horas y respuestas de un toque |
| Empleado (`/turno`) | ¿Qué hago ahora? | Una sola tarea a la vez, con su teclado, su cámara o un botón grande |

## La firma: luces de pista
Una luz por tarea (`componentes/luces.tsx`). Se entiende de lejos cuánto va y dónde está el problema.

| Luz | Significa |
|---|---|
| Llena (azul; blanca en la cabina) | Lista |
| Aro | Toca ahora |
| Apagada | Más adelante |
| Amarilla, naranja o roja | Necesita atención |

`Aproximacion` dibuja las luces de una pista en perspectiva, con un destello que corre: alguien está guiando. Es fondo: nunca pasa por detrás de un texto, se recorta con máscara.

## Color

| Token | Valor | Uso |
|---|---|---|
| `azul` | `#1a4ae0` | Acción y selección. El único color de acción |
| `azul-suave` | `#eaf0ff` | Opción elegida, respuestas rápidas |
| `noche`, `noche-2` | `#070f2c`, `#0d1a47` | Base de la utilidad `cabina`, con aurora cobalto |
| `pista` / `papel` | `#edf2fc` / `#ffffff` | Fondo / hojas |
| `tinta`, `tinta-2`, `tinta-3` | `#0c1634`, `#4b5672`, `#5d6883` | Título, apoyo, texto tenue |

**El semáforo no decora.** Verde, amarillo, naranja y rojo solo dicen cómo va algo, y la causa siempre está escrita cerca.
En la Torre, el Dueño nunca ve naranja: mientras Gerencia lo resuelve, para él es amarillo.

**Cada área tiene su pieza** (`componentes/area.tsx`): un ícono Phosphor relleno sobre degradado con brillo, como una app del teléfono. Ninguna usa los colores del semáforo. Un área nueva sin entrada ahí usa una pieza neutra azul.

## Letra
Instrument Sans, pesos 500 y 600. Los números grandes van angostos (`font-stretch: 80%`) y de ancho fijo. Títulos con espaciado de −0,022 a −0,04 em.

## Componentes
- **Cabina:** panel noche, radio 32 px. Una por pantalla. Dentro, la clase `noche` cambia las luces.
- **Hoja (`.hoja`):** blanca, radio 24 px, con doble bisel: filo, marco de vidrio y filo exterior.
- **Pase:** cada evento es un pase de abordar con su día, sus luces por área y lo que le falta.
- **Línea:** 72 horas, un carril por evento. Cada pieza está donde vence; el bloque blanco es el evento.
- **Botones:** píldora. `.boton-claro` y `.boton-vidrio` solo sobre la cabina. Con flecha, va en su propio círculo (`.isla`).
- **Cajón (`.cajon`):** sube desde abajo en el teléfono y sale de la campana en escritorio.

## Presencia
Torre es alguien que está ahí, no una función escondida.
- «Torre está revisando», con una luz que late y la hora real de la última vuelta del vigilante. Si pasan 15 minutos, se pone en rojo y lo dice.
- «Torre notó esto» permite actuar ahí mismo: **Preguntar al área** o **Preguntar a Gerencia**.
- Al empleado se le acompaña, no se le vigila: «Si algo te frena, avisa y te ayudamos».

## Reglas
1. Nunca desplazamiento horizontal en el teléfono. El calendario ahí es una lista por día.
2. Una sola acción principal por tarjeta.
3. Lo primero que se lee es una frase que dice cómo va todo.
4. En «Mi turno», el botón principal se ve sin desplazarse en un teléfono de 375 × 812.
5. Sin etiquetas pequeñas encima de los títulos.
6. Texto normal con contraste de 4,5 o más.
7. Curva única: `cubic-bezier(0.32, 0.72, 0, 1)`. El movimiento se apaga si la persona pidió menos movimiento.
