# Sistema visual de Torre de Control

Blanco, negro y el color de la aplicación: aquí, el naranja. Encima, alguien que acompaña: Torre, una cara hecha de puntos de luz.
Es la guía de todas las aplicaciones de la empresa. Los valores de Torre viven en `app/globals.css`; este archivo explica cómo usarlos.

Ni videojuego (sombras pesadas, brillos, degradados) ni plano y gris. El color siempre dice algo.

## Cada área se reconoce de un vistazo
Todas comparten la forma: la letra, los espacios, las piezas y el compañero. **El color, no:** cada una tiene el suyo, porque quien trabaja en varias tiene que saber dónde está parado sin leer. Si dos se confunden, alguien anota algo donde no era.

| Aplicación | Color | Letra encima | Texto de ese color | Suave y borde | Su dibujo |
|---|---|---|---|---|---|
| Torre | `#dd2f06` naranja | blanca | `#b32604` | `#fff1ea`, `#ffd0bf` | Ondas de radar |
| Lavandería | `#1d5fd6` azul | blanca | `#1749a8` | `#eaf1fe`, `#bcd2fb` | Burbujas |
| Limpieza | `#3cc8d0` aguamarina | negra | `#0b6a71` | `#e6f8f9`, `#a9e4e7` | El rocío de un atomizador |
| Inventario | `#0a7a3f` verde | blanca | `#075c2f` | `#e6f6ec`, `#aedcc0` | Cajas apiladas |
| Evaluaciones | `#6b1d6e` ciruela | blanca | `#54155a` | `#f8ecf8`, `#e0bde1` | Una hoja con vistos |
| La app central y su administración | `#d9a034` dorado | negra | `#7a5200` | `#fdf5e4`, `#f0d8a4` | El equipo, persona por persona |

- **Dónde va el color:** la franja de arriba (la dibuja la app central, con el ícono y el nombre), la entrada donde habla el compañero (`pintada`), el botón del siguiente paso, la pestaña activa, los contadores, el foco y el ícono del teléfono. Nada más: el resto sigue en blanco y negro.
- **El aro del compañero** y su dibujo de puntos también son del color de su área. La cara y la forma de hablar son las mismas en todas.
- **Una aplicación nueva trae color propio**, que no se confunda con los que ya hay, y su dibujo (`lib/dibujo.ts`). La letra encima se lee con contraste de 4,5 o más.
- Verde, amarillo y rojo de estado no cambian de una aplicación a otra, y van siempre con su palabra.

## Cada pantalla responde una pregunta

| Quién | Su pregunta | Cómo se responde |
|---|---|---|
| Dueño y Gerencia (`/torre`) | ¿Cómo va el hotel y qué me necesita? | Torre lo dice en una frase; el mapa muestra cada área, y lo que espera una decisión está guardado a un toque |
| Dueño y Gerencia (`/torre/mapa`) | ¿Qué falta, dónde, y quién está en eso? | El edificio con sus zonas: lo que falta se ve en su sitio y se encarga tocándolo |
| Gerencia (`/panel/ordenes`) | ¿Qué pedí y en qué quedó? | Órdenes abiertas, rutinas y terminadas, con buscador y páginas |
| Gerencia (`/panel`, el Cuaderno) | ¿Qué hay y qué día? | Los eventos por día, cada uno con una sola etiqueta: sin confirmar, debe tanto o pagado |
| Gerencia (`/panel/cotizar`) | Una por pantalla: qué es, quién, qué día… | Botones grandes con las respuestas de siempre. Escribir es la excepción |
| Gerencia (`/panel/eventos/…`) | ¿Qué hago ahora con este evento? | Una frase y un botón. Lo demás, guardado |
| Cliente (`/c/…`) | ¿Qué estoy aceptando? | La cotización completa y un botón. Sin cuenta y sin nada de Torre |
| Cocina y salones (`/orden/…`) | ¿Qué preparo? | La hoja de siempre, con letra grande y sin precios. Se imprime tal cual |
| Empleado (`/turno`) | ¿Qué hago ahora? | Sin nada, la cara saluda. Con algo, una sola pregunta y sus respuestas grandes |
| Empleado (`/turno/eventos`) | ¿Qué hay hoy y qué viene? | Lo de hoy completo, lo demás en una línea y el mes detrás de un botón. Sin precios |

## Lo pendiente está guardado
Vale para todas las aplicaciones (27 de diciembre de 2026). **Al entrar se ve la pantalla limpia: ni listas debajo del saludo ni globos que salen solos.**
- **Un botón** debajo de lo que dice (`guardado`) cuenta cuánto hay y si algo no puede esperar: «3 pendientes», «3 pendientes, 1 urgente», «1 pendiente urgente». Sin nada pendiente dice «En qué me fijé».
- **La lista se abre solo si alguien lo toca**, justo debajo, y se guarda con el mismo botón. Cada vez que se entra está cerrada; solo sale abierta si se llega tocando «Ver las cosas urgentes».
- «En qué me fijé» va al final de la lista. Si no hay nada pendiente, se ve de una vez.
- La frase dice lo más importante; no recita la lista.
- Lo que es trabajo de la persona no se guarda: sus tareas del turno, los turnos de hoy, la cuenta del día.
- Las ideas para preguntarle salen al tocar el campo, no antes.

## Una pregunta a la vez
Lo pidió la persona el 28 de diciembre de 2026: «no va a servir de nada el mejor código del mundo» si el personal se marea.
- **Una pregunta por pantalla**, dicha como la diría alguien: «¿Qué van a comer?», no «Alimentos y bebidas».
- **Tocar antes que escribir.** Las respuestas de siempre son botones; «Otra» abre el campo. Si basta con tocar, la pantalla avanza sola y no hay «Siguiente».
- **Nada se pierde:** se puede salir y volver a la mitad. Al final se ve todo junto y se toca lo que haya que corregir.
- **Cada cosa tiene un paso que sigue**, con un botón. Lo que no se usa a diario va en un renglón cerrado que dice lo importante («0 de 13 listas»).
- Donde se está llenando algo, Torre no aparece en la esquina ni está el menú de abajo (`conCalma`, en `componentes/menu.tsx`).

## Las cuatro ideas

1. **Lleno está hecho, vacío falta.** Los puntos son el idioma de la casa: las tareas, la cara de Torre, su dibujo y el piso del mapa.
2. **Un botón de color por pantalla:** el siguiente paso. Las demás acciones van en negro, o en blanco con borde.
3. **Durazno es «aquí falta algo».** En el mapa las áreas no llevan su color, solo su ícono: se pinta la que pide ayuda. Lo que no tiene a nadie va con borde punteado.
4. **Lo que dice Torre va sobre su color** (`pintada`) y es lo más grande de la pantalla. En el teléfono la entrada va de borde a borde, pegada a la franja. En computadora la sala lleva el mapa, y la entrada pintada queda para las demás pantallas. Una sola por pantalla.

## Color

| Token | Valor | Uso |
|---|---|---|
| `pista`, `papel` | `#fafafa`, `#ffffff` | Fondo y tarjetas |
| `suave`, `gris` | `#f5f5f5`, `#ebebeb` | Franjas, pestañas, lo que está de fondo |
| `linea`, `linea-2` | `#e5e5e5`, `#d4d4d4` | Bordes |
| `tinta`, `tinta-2`, `tinta-3` | `#171717`, `#525252`, `#6b6b6b` | Título y acción, apoyo, texto tenue |
| `marca` | `#f0360a` | Puntos, líneas y pestaña activa |
| `marca-boton`, `marca-boton-2`, `sobre` | `#dd2f06`, `#b32604`, `#ffffff` | Lo que va pintado (la entrada y el botón), al pasar el ratón, y la letra que va encima |
| `marca-2` | `#c62b05` | Texto naranja |
| `marca-suave`, `marca-linea` | `#fff1ea`, `#ffd0bf` | Durazno y su borde |
| `verde`, `amarillo`, `rojo` | `#15803d`, `#d18700`, `#b3141d` | Va bien, espera, riesgo. Siempre con su palabra al lado |

- No se usan colores sueltos en las pantallas. Si algo no se lee, falta un token.
- En los avisos y en los eventos, al Dueño se le muestra en amarillo lo que Gerencia ya está resolviendo. En la sala de control los dos ven lo mismo.

## Letra
Instrument Sans. El título de la pantalla en peso 400 y grande (27 px en el teléfono, 34 px en computadora); los de sección en 500 y los de cada cosa en 600. Los números llevan ancho fijo.

## Forma
- Tarjetas blancas con una línea de 1 px y radio de 12 px, sin sombra. Solo lo que flota (los diálogos) la lleva. Nunca una tarjeta dentro de otra.
- Botones, campos y opciones con radio de 8 px. Redondos, solo los puntos, los contadores, las personas, los interruptores y las áreas del mapa.
- Cada decisión cabe en una línea: su botón, «¿Por qué?» y «Más».

## Piezas

| Pieza | Dónde | Qué muestra |
|---|---|---|
| `Ser` | `ser.tsx` | La cara de Torre: cómo está todo. Mira lo que tocas |
| `Dibujo`, `Dicho` | `ser.tsx`, luces en `lib/dibujo.ts` | El radar que acompaña lo que dice, sin cruzar el texto, y lo que dice, palabra por palabra |
| `Cara`, `Dibujo`, `Campo` | `lib/puntos.ts` | El motor de puntos, el mismo en todas las aplicaciones: un solo reloj a 30 cuadros por segundo, y nada si no está a la vista. Los colores salen de los estilos |
| `Mapa`, `Tablerito` | `sala/mapa.tsx` | Torre conectada a cada área. En el teléfono, las mismas áreas en dos columnas |
| `Casa`, `Zona`, `Lista` | `mapa/casa.tsx`, `mapa/panel.tsx` | El edificio por dentro. Al lado, la zona donde se está: qué falta, quién lo tiene y «Pedir algo aquí» |
| `Guardado`, `Asuntos` | `sala/asuntos.tsx` | El botón que dice cuánto espera, y lo que abre: qué pasa, por qué y cómo resolverlo ahí mismo |
| `Juntas` | `sala/juntas.tsx` | Lo que ninguna aplicación ve sola: solo lo que cambió, con el paso a Números |
| `TarjetaHallazgo` | `numeros/hallazgo.tsx` | Un hallazgo: qué es, el dibujo que lo muestra y cómo pedir que alguien lo revise |
| `Barras`, `Dos`, `Mini`, `Tabla` | `numeros/barras.tsx` | Los gráficos |
| `Consola` | `sala/voz.tsx` | Para preguntarle o pedirle algo |
| `EnVivo` | `sala/envivo.tsx` | «Acaba de pasar», también en las otras aplicaciones |
| `Acompana` | `acompana.tsx`, frases en `lib/compania.ts` | Torre en la esquina de las demás pantallas, callada: al tocarla dice lo que hay en cada una |
| `Companero` | `turno/companero.tsx` | En qué puede ayudar Torre a quien está trabajando |
| `Hoja` | `turno/hoja.tsx` | Una pregunta que sube desde abajo, con respuestas grandes. Una a la vez |
| `Pedir`, `Pedidos` | `turno/pedir.tsx`, `turno/pedidos.tsx` | Pedirle algo a otra área en tres preguntas, y ver en vivo quién lo tiene |
| `Orden` | `orden.tsx` | La orden de quien coordina: a qué área o persona, para cuándo y con qué prueba |
| `Luces`, `Barra` | `luces.tsx`, `medidor.tsx` | Un punto por tarea; el dinero recibido y lo cumplido |
| `Etapas` | `mando/etapas.tsx` | El recorrido Apartado → Cobrado de un evento |
| `Renglon`, `Mes` | `renglon.tsx`, `mes.tsx` | Un evento en el cuaderno; el mes, con un punto en los días que tienen algo |
| `Contador`, `FichaCarta` | `contador.tsx`, `ficha-carta.tsx` | Cuántos, con más y menos; un menú o un extra con su precio y lo que trae |

## La casa por dentro
La parte operativa de la Torre: se entra desde la sala, y va en **dorado**, no en naranja, porque es la casa entera y no una sola área. Se ve como un tablero de logística (maqueta clara, paredes cortadas, un solo acento, líneas en el piso), nunca como un dibujo animado.
- **Nada se mueve de adorno.** Una cosa aparece en su sitio porque alguien terminó su tarea, y una persona cambia de zona porque tomó otra. Si nadie hizo nada, la imagen está quieta.
- **Lo que está, está pintado; lo que falta es solo su contorno.** Rojo: nadie lo tiene, o hay un problema. Dorado: alguien está en eso. Gris: todavía no toca. Siempre con su frase al lado.
- **La línea dorada del piso** va de la persona a lo que tiene entre manos. A la gente se la ubica por su tarea o su área, no por dónde camina, y la pantalla lo dice.
- El número de una zona por fuera es el de cosas en rojo que se ven al entrar. Sin cifras de dinero.
- **El edificio no se dibuja a mano:** sale del plano (`lib/plano.ts`) y de lo que cada rubro pone en su mapa (`Rubro.mapa`). Una zona nueva es una línea; un objeto nuevo, una entrada en `objetos` y su pieza en `salon.ts`.
- Si el aparato no puede dibujarlo, la lista de zonas hace lo mismo sin el dibujo. Quien quitó el movimiento lo ve ya abierto y sin paseos.

## Gráficos
- Primero la frase, después el dibujo. El gráfico muestra lo que la frase ya dijo.
- Una barra por día, siempre los mismos 35 días, para que dos gráficos se puedan comparar. Un día que nadie contó es un hueco, no un cero.
- La última semana va en negro; lo anterior, en gris (`antes`), para comparar. El color solo si esa semana necesita que alguien la mire. La línea punteada es «lo de siempre», con su número.
- Al pasar el dedo o el ratón se lee cada día, y «Ver los días» lo da escrito.
- Un ojo marca lo que conviene mirar y un visto, lo que mejoró.
- Nada de dos escalas en un mismo dibujo.

## Dinero
- Solo lo ven Gerencia y Dirección. En un pendiente va antes de «Lo cuenta…», y en los números de cada aplicación, con su «$».
- Con centavos hasta $100 y sin ellos desde ahí (`nucleo/en-numero.ts`), con punto para los miles y coma para los centavos.
- Nunca en un título, en una frase ni en lo que se le manda a un empleado. Al pedir que alguien revise un gasto, se le avisa a quien lo pide: «Los montos no van en la orden».

## Presencia
Torre es alguien que está ahí, no una función escondida.
- **Su cara nunca miente:** sale del parte, no de la decoración. Si está en calma es porque no hay nada que resolver, y solo entonces se duerme (a los 90 segundos sin que nadie toque nada).
- **Nunca hay dos caras a la vista.** Si se abre su panel, la de la esquina se va.
- **No interrumpe.** En las demás pantallas espera en la esquina, con el número de lo que no puede esperar. Lo que sabe de esa pantalla lo dice cuando se le toca, y sale de sus datos.
- Lo que se hace en otra aplicación lo dice: qué cambia allá se lee antes de tocar el botón. Si no salió, Torre no celebra.
- Siempre se puede saber por qué: «¿Por qué?» en cada decisión y «En qué me fijé» al final.
- «Dejar para después» aparta algo dos horas, solo en ese equipo, y siempre se puede traer de vuelta.
- Las chispas del mapa son movimientos reales: si no pasó nada, no hay chispas.
- «Torre revisó hace 1 min», con la hora real de la última vuelta del vigilante. Si pasan 15 minutos, se pone en rojo y lo dice.
- Es sobria: dos ojos y una luz. Sin manos, sin disfraces y sin chistes.
- Quien no quiera movimiento lo quita ahí mismo («Quitar movimiento») y se recuerda. Si el aparato ya lo pide, Torre se queda quieta sola.
- La voz es la del propio aparato, solo si la persona la enciende. Nada de lo que dice sale del equipo.
- Al empleado se le acompaña, no se le vigila. Si ya avisó un problema, no se le reclama la hora.

## Reglas
1. Nunca desplazamiento horizontal en el teléfono.
2. En el teléfono, lo que hay que decidir va pegado a lo que dice Torre. El resto va en pestañas (La casa, Aplicaciones, En vivo, Agenda): nunca una página larguísima.
3. Lo primero que se lee es una frase que dice cómo va todo.
4. En «Mi turno», el botón principal se ve sin desplazarse en un teléfono de 375 × 812.
5. Sin etiquetas pequeñas encima de los títulos.
6. Texto normal con contraste de 4,5 o más. El color nunca es la única señal.
