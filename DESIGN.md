# Sistema visual de Torre de Control

Interfaz premium, limpia y fácil de leer de un vistazo. Misma familia que Vela, Pragma y Pherce.
Los valores viven en `app/globals.css`; este archivo explica cómo usarlos.

## Color

**El azul manda.** Es el único color de acción: botones, menú activo, día de hoy, opción elegida, avance y panel principal.

| Token | Valor | Uso |
|---|---|---|
| `azul` | `#1a4ae0` | Acción principal y selección |
| `azul-2` | `#1239b8` | Al pasar el cursor; texto sobre celeste |
| `azul-suave` | `#eaf0ff` | Reservas, menú activo, opción elegida, íconos |
| `panel-azul` | degradado `#1f54ee` → `#1440c4` | Héroe, entrada, cabecera de «Mi turno», tarjeta de acceso |
| `pista` / `papel` | `#f3f6fc` / `#ffffff` | Fondo / tarjetas |
| `tinta`, `tinta-2`, `tinta-3` | `#0c1634`, `#4b5672`, `#5d6883` | Título, apoyo, texto tenue |

**El semáforo no decora.** Verde, amarillo, naranja y rojo solo dicen cómo va algo, siempre con una palabra al lado.
El Dueño nunca ve naranja: mientras Gerencia lo resuelve, para él es amarillo, también en los puntitos de cada área.

**Cada área tiene su ícono y su color** (`componentes/area.tsx`): celeste, rosa, cian, violeta, café y pizarra.
Ninguno se confunde con el semáforo. Un área nueva sin entrada ahí usa un ícono neutro azul.

## Presencia
Torre es alguien que está ahí, no una función escondida.
- **Radar que gira** (`Radar vivo`) en el panel principal y en la entrada. En «Mi turno» está quieto: al empleado se le acompaña, no se le vigila.
- **Luz verde que late** junto a «Torre cuida 42 tareas en 6 eventos» y la hora de la última lectura.
- **«Torre notó esto»** (`componentes/vigia.tsx`, reglas en `nucleo/vigia.ts`): hasta cuatro observaciones reales, de lo más grave a lo que salió bien.
- Su cara es el logo. Nada de esferas moradas ni destellos de «IA».

## Letra
Instrument Sans, pesos 500 y 600. Títulos con espaciado de −0,022 a −0,04 em. Números de ancho fijo.

## Formas
- Tarjeta (`.hoja`): blanca, radio 20 px, filo fino y sombra mínima. El héroe, 28 px.
- Botones y campos: 12 a 14 px. Filtros y pastillas: redondos.
- Marca de agua: anillos finos de radar, solo sobre azul.
- Logo: una T de bloques que es una torre con su luz verde. Sobre azul se usa `claro`.

## Reglas
1. Nunca desplazamiento horizontal en el teléfono. El calendario ahí es una lista por día.
2. Una sola acción principal por tarjeta; las demás van en blanco.
3. Lo primero que se lee es una frase que dice cómo va todo.
4. En el teléfono, los botones de las tareas miden al menos 54 px y el menú va abajo.
5. Texto normal con contraste de 4,5 o más.
6. Movimiento corto y con sentido; se apaga si la persona pidió menos movimiento.
