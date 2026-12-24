# Sistema visual de Torre de Control

Dos ambientes con las mismas piezas:
- **Sala de control** (`.noche`, Gerencia y Dirección): oscura, como una central de mando. Torre en el centro, el hotel conectado a su alrededor y todo al momento.
- **Mi turno** (el personal): clara y con botones grandes, para leer al sol y con una mano. Torre va arriba, en lo oscuro, y habla de una sola cosa.

Tarjetas sobre un fondo apenas verdoso y una sola pieza protagonista en verde profundo.
Los valores viven en `app/globals.css`; este archivo explica cómo usarlos.

Ni videojuego (sombras pesadas, botones con relieve, brillos) ni plano y gris (todo blanco con líneas). El color siempre dice algo.

## Cada pantalla responde una pregunta

| Quién | Su pregunta | Cómo se responde |
|---|---|---|
| Dueño y Gerencia (`/torre`) | ¿Cómo va el hotel y qué me necesita? | Torre lo dice en una frase; el mapa muestra cada área y cada aplicación, y lo que espera una decisión se resuelve ahí mismo |
| Gerencia (`/panel/ordenes`) | ¿Qué pedí y en qué quedó? | Órdenes abiertas, rutinas y terminadas, con buscador y páginas |
| Gerencia (`/panel`) | ¿Cómo van los eventos? | Los próximos días, el recorrido de cada reserva y sus áreas |
| Empleado (`/turno`) | ¿Qué hago ahora? | Una sola tarea a la vez, con su teclado, su cámara o un botón grande |

## Las cuatro ideas

1. **Lleno está hecho, rayado falta.** Vale para todo: el medidor, el cobro, los días y las tareas de cada área. Se aprende una vez.
2. **Una protagonista por pantalla.** `Protagonista` (verde profundo, `.hondo`) lleva lo más importante: la cuenta regresiva y el recorrido Apartado → Preparando → Listo → En curso → Cobrado, como el de un pedido.
3. **Cada área tiene su tono y su ícono** (`componentes/area.tsx`). Todos los tonos son fríos.
4. **Los cálidos son solo para avisar.** Amarillo, naranja y rojo nunca decoran, y la causa siempre está escrita cerca.

## Color

| Token | Valor | Uso |
|---|---|---|
| `bosque` | `#0f3f2f` | Marca, pestaña elegida, protagonista |
| `marca`, `marca-2` | `#1b7a55`, `#125a3e` | Acción y selección. El único color de acción |
| `marca-suave`, `marca-linea` | `#e4f4eb`, `#a9d8bf` | Opción elegida y su borde |
| `pista`, `papel`, `suave` | `#eff3ef`, `#ffffff`, `#f4f7f4` | Fondo, tarjetas, franjas |
| `tinta`, `tinta-2`, `tinta-3` | `#14231c`, `#4c5d54`, `#5f7067` | Título, apoyo, texto tenue |
| `amarillo`, `naranja`, `rojo` | `#dc9a17`, `#e2642a`, `#d23743` | Por revisar, atrasado, en riesgo |

- `.hondo` reescribe los tokens para sus hijos: dentro se usan los mismos nombres. `.claro` los devuelve, para lo que se abre desde ahí.
- `.tono` recibe un matiz en `--h` y entrega `--tono`, `--tono-suave`, `--tono-medio` y `--tono-tinta`. Lo usan las áreas y los tipos de reserva: estadías en verde, eventos en índigo.
- Un área nueva sin entrada propia recibe un tono estable, calculado con su nombre.
- `.noche` reescribe los mismos tokens en oscuro. No se usan colores sueltos: si algo no se lee ahí, falta un token.
- En los avisos y en los eventos, al Dueño se le muestra en amarillo lo que Gerencia ya está resolviendo. En la sala de control los dos ven lo mismo.

## Letra
Geist, pesos 400 y 500. Títulos de 28 px y cifras grandes con espaciado de −0,03 em. Los números que cambian llevan ancho fijo.

## Forma
- Tarjetas con radio de 18 a 20 px y una sombra que casi no se ve. Nunca una tarjeta dentro de otra.
- Botones y pestañas en píldora, sin relieve. Una sola acción principal por tarjeta; lo demás es secundario.
- Movimiento corto y una sola vez: al abrir, los medidores se llenan. Se apaga si la persona pidió menos movimiento.

## Piezas

| Pieza | Dónde | Qué muestra |
|---|---|---|
| `Protagonista`, `Foco` | `tablero.tsx`, `mando/resumen.tsx` | Lo próximo, o la reserva elegida |
| `Medidor`, `Barra` | `medidor.tsx` | Avance de tareas y dinero recibido |
| `Etapas` | `mando/etapas.tsx` | El recorrido de una reserva |
| `Pista` | `mando/pista.tsx` | Los próximos 10 días. En el teléfono, una lista |
| `Mapa` | `mando/mapa.tsx` | Una tarjeta por área: cómo va, cuánto lleva y quién está |
| `Luces` | `luces.tsx` | Una cápsula por tarea |
| `Actividad` | `actividad.tsx` | Lo último que pasó. Lo que hizo el sistema solo lleva su logo |
| `Ser`, `Dicho` | `ser.tsx` | Torre: su cara dice cómo está todo (calma, atenta, alerta, pensando, hablando, celebra, duerme) y lo que dice aparece palabra por palabra |
| `Mapa` | `sala/mapa.tsx` | Torre conectada a cada área y a cada aplicación |
| `Asuntos` | `sala/asuntos.tsx` | Lo que espera una decisión, con cómo resolverlo ahí mismo |
| `EnVivo` | `sala/envivo.tsx` | Lo que está pasando, también en las otras aplicaciones |
| `Orden` | `orden.tsx` | Encargarle algo a alguien, o pedirlo a otra área |
| `Acompana` | `acompana.tsx` | Torre a mano en las demás pantallas de mando |
| `Companero` | `turno/companero.tsx` | En qué puede ayudar Torre a quien está trabajando |

En el mando todo está conectado: al elegir una reserva, el resto del tablero muestra solo lo suyo y las áreas que no participan se apagan.

## Presencia
Torre es alguien que está ahí, no una función escondida.
- «Torre revisó hace 1 min», con la hora real de la última vuelta del vigilante. Si pasan 15 minutos, se pone en rojo y lo dice.
- **Su cara nunca miente:** sale del parte, no de la decoración. Si está en calma es porque no hay nada que resolver.
- Es sobria: ojos, antena y luz. Sin manos, sin disfraces y sin chistes. Con menos movimiento pedido, se queda quieta.
- La voz es la del propio aparato, solo si la persona la enciende. Nada de lo que dice sale del equipo.
- Al empleado se le acompaña, no se le vigila. Si ya avisó un problema, no se le reclama la hora.

## Reglas
1. Nunca desplazamiento horizontal en el teléfono.
2. En el teléfono, lo que hay que decidir va justo después de lo próximo. En la sala de control, el resto va en pestañas (La casa, Aplicaciones, En vivo, Agenda): nunca una página larguísima.
3. Lo primero que se lee es una frase que dice cómo va todo.
4. En «Mi turno», el botón principal se ve sin desplazarse en un teléfono de 375 × 812.
5. Sin etiquetas pequeñas encima de los títulos.
6. Texto normal con contraste de 4,5 o más. El color nunca es la única señal.
