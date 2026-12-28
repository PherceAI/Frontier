# Torre de Control

Lee `README.md`, `PRODUCT.md` y `DESIGN.md`. El plan completo está en `docs/05-plan-por-fases.md`.

## Estado (28 de diciembre de 2026)
- Fases 1 y 2 publicadas. El código está en GitHub: `PherceAI/Frontier`, rama `main` (repositorio público: nada de datos reales ni claves). El nombre, los espacios y las áreas de la empresa viven en las variables del servidor (`lib/db/empresa.ts`).
- **Conectada a la app central de la empresa** (`lib/central.ts`, `nucleo/central.ts`, `/api/central/…`): una sola puerta desde la que se decide quién entra y con qué perfil. Falta verla en teléfonos reales, con avisos de verdad.
- **Cuaderno, cotización, pagos y orden de pedido** (28 de diciembre de 2026, **publicado ese mismo día**). Reemplaza al centro de mando y al calendario, que mostraban casi lo mismo: el menú de Gerencia queda en Torre, Cuaderno, Órdenes y Equipo.
  - **La regla de la persona: la fuerza va por dentro; en la pantalla, una sola pregunta a la vez.** El personal ya tiene pantallas que lo marean. Antes de agregar algo a una pantalla, buscar qué quitar.
  - Cotizar (`app/panel/cotizar`) es una pregunta por pantalla y el mismo recorrido sirve para cambiar. Las cuentas y los pasos son puros y viven en `lib/cotizar.ts`: una pantalla no importa nada de `nucleo/`.
  - El total lo suma el servidor con los precios de cada línea (`exigirCuadre`); solo se escribe a mano si no hay precios. En una estadía, las habitaciones y la comida se cobran por noche o por día (`veces`, y `repite` en el rubro). La lista de menús y precios (`carta`) se llena sola al cotizar.
  - El cliente acepta **una versión exacta** en `/c/…`, un enlace firmado y sin cuenta (`lib/auth/enlace-cliente.ts`). Si después cambia algo, hay que mandarle la nueva.
  - Un pago se guarda una sola vez aunque se toque dos, con su medio y la foto. No se borra: se anula y queda el rastro.
  - La orden de pedido (`/orden/[id]`) sale de lo cotizado, **sin un solo precio**. La ve todo el equipo.
  - Los detalles que se confunden (el color de los listones) son datos con nombre, no notas: van en la orden, en la tarea de quien monta y en lo que acepta el cliente.
  - `lib/evento.ts` dice qué sigue en cada evento: una frase y un solo botón.
  - Supuestos por confirmar: 50 % de anticipo, 48 horas de apartado y que solo Gerencia y Dirección cotizan.
- **El equipo se coordina** (28 de diciembre de 2026, **publicado ese mismo día**; falta verlo en teléfonos reales). `/turno` abre con la cara: saluda, o hace una sola pregunta («Carla necesita esto. ¿Vas tú?»: Yo voy, En un rato, No puedo).
  - **La ley: quien dijo «Yo voy» la tiene hasta que otra persona diga que va.** Siempre hay un nombre. Las reglas están en `nucleo/pasar.ts` y contadas en `docs/06`.
  - Quien pide lo hace paso a paso (`app/turno/pedir.tsx`), ve en vivo quién lo tiene (`lib/pedido.ts`) y dice si llegó. Las frases de Torre van en `lib/guia.ts` y `lib/pedido.ts`, nunca en la pantalla.
  - Si nadie puede, en `/torre` sale «¿Quién va por…?» con lo que contestó cada persona (`parte.ts`, tipo `quien`).
  - **Calendario para todo el equipo** (`/turno/eventos`, `nucleo/agenda.ts`): sin precios ni teléfonos. En la orden de pedido, el empleado ve «Quién hace qué».
  - «Mi turno» se actualiza cada 3 segundos (`Vivo`).
- Comunicación y cumplimiento (`nucleo/cumplimiento.ts`, `nucleo/vigilante.ts`): la Torre pregunta, espera respuesta, insiste y sube. Lee `docs/06-ciclo-de-cumplimiento.md` antes de tocar avisos o tareas.
- Sigue, cuando la persona lo pida: marcar en la orden lo que cambió y que cocina diga «recibido», horario de la semana, subir la orden en Excel y el cierre del evento. Órdenes de compra: sin empezar.
- Las proporciones del hotel (1 camarero por 15 personas, 2 toallas por huésped), los `puntos` de cada tarea y los tiempos de espera son supuestos: la persona los confirmará.
- **Torre es el ente central** (publicado el 24 de diciembre de 2026). `/torre` es la sala de control de Gerencia y Dirección: el personaje (`componentes/ser.tsx`), el mapa vivo, lo que espera una decisión (guardado en un botón), lo que pasa en este momento y las otras aplicaciones. Lo arma `nucleo/parte.ts`, que solo lee.
- **La casa por dentro** (28 de diciembre de 2026, **publicada ese mismo día**): `/torre/mapa`, el edificio en 3D con todas sus zonas, movido por lo que la gente va terminando. Solo Gerencia y Dirección. Qué hay y qué falta en cada zona lo arma `nucleo/mapa.ts`, que solo lee del parte; el dibujo está en `componentes/mapa/` (three, cargado solo ahí). El plano es un dato de la empresa y va en `EMPRESA_PLANO` (`lib/plano.ts`): **nunca en este repositorio**. Sin plano no hay botón ni página. Lo que se pide desde una zona guarda su lugar en el origen (`zona:…`). Reglas de aspecto en `DESIGN.md`.
- **Órdenes y rutinas** (`nucleo/encargos.ts`): cualquier cosa se le encarga a un área o a una persona. Es una `operacion` con `clase='encargo'`, así que hereda todo el ciclo de cumplimiento. El personal también puede pedirle algo a otra área.
- **Piloto** (`nucleo/piloto.ts`): si está encendido, Torre reparte sola lo que nadie tomó entre quienes están en turno. Empieza apagado; lo enciende una persona y queda en la bitácora.
- **Se le habla** (`nucleo/entender.ts`, `nucleo/conversar.ts`): entiende preguntas y órdenes escritas, con reglas. Una orden siempre se muestra antes de enviarse.
- **Oye a las otras aplicaciones** (`nucleo/pulso.ts`, `nucleo/fuentes.ts`): la app central le pregunta a cada una cómo va y se lo entrega. Torre nunca lee los datos de otra. Si una se calla, se dice con la hora de lo último. A qué área le toca lo de cada una está en `fuentes` (`rubros/hotel-eventos.ts`), con el `id` que tiene en la app central: Evaluaciones es `examenes`.
- **Manda en las otras aplicaciones** (`nucleo/mandar.ts`, 26 de diciembre de 2026): un pendiente que cuenta otra aplicación trae sus botones («Recordárselo», «Poner a Rosa»). Torre no sabe qué hacen: devuelve lo que esa aplicación le dio, y ella decide si todavía se puede. Solo Gerencia y Dirección, y queda en la bitácora. Si no salió, se dice y no se celebra.
- **Junta los números de todas** (`nucleo/numeros.ts`, `nucleo/cruces.ts`): guarda lo que cada una cuenta de cada día y los suyos, y compara. Qué se compara con qué está en `cruces` (`rubros/hotel-eventos.ts`): para mirar algo nuevo se agrega ahí, no en la pantalla. Reglas que no se aflojan: con pocos días dice cuántos faltan; una diferencia se dice solo si es más grande que el vaivén normal; hoy no cuenta porque no ha terminado; y **nunca dice que una cosa cause la otra**. Se ve en `/torre`, «Lo que se ve al juntarlas», y completo en `/torre/numeros`.
- **El dinero lo ven solo Gerencia y Dirección** (26 de diciembre de 2026). Cada aplicación lo manda marcado: `dinero` en una cifra, `monto` en un pendiente y la unidad «$» en un número del día. **Nunca va en un texto**, porque un título o una frase terminan en la orden de un empleado. Al pedir una revisión desde un cruce de dinero, la orden lleva qué mirar y no cuánto (`Hallazgo.dinero`). `historia()` y `conversar()` piden el perfil.
- **Compañero** (`app/turno/`, frases en `lib/guia.ts`): Torre saluda, dice el siguiente paso, comenta lo que la persona va contando, celebra y recuerda lo pendiente en las otras aplicaciones.
- Torre habla con reglas. No presentarla como IA hasta la Fase 3.
- Fases 3 (IA con Gemini) y 4 (cierre): cada una espera el visto bueno de la persona.

- **Diseño claro y compañero en cada pantalla** (24 de diciembre de 2026): reemplaza el verde oscuro. La cara, el dibujo y el mapa se hacen con puntos (`lib/puntos.ts`). En las demás pantallas Torre espera callada en la esquina y, al tocarla, dice lo que hay en cada una (`componentes/acompana.tsx`, frases en `lib/compania.ts`). **Lo pendiente está guardado en un botón y nada sale solo** (27 de diciembre de 2026; la regla está en `DESIGN.md`). Cambiar una frase es cambiar su regla, nunca escribirla en la pantalla.
- **Cada aplicación tiene su color** (27 de diciembre de 2026): el de Torre es el naranja. Los de todas, y dónde va el color, están en `DESIGN.md`. Dentro de la app central el teléfono no repite la cabecera: `app/layout.tsx` marca `data-dentro` y los estilos la esconden.
- Pendiente: en la página de un evento, muy de vez en cuando React avisa que la página no coincidió (error 418) cuando el compañero tarda en llegar. Se repara solo y ya pasaba antes del rediseño.

## La puerta única
- Con `CENTRAL_URL`, **quién entra se decide allá**, no aquí: Equipo no agrega, no da PIN ni da de baja (las acciones también se niegan en el servidor). Aquí se organiza: qué áreas cubre cada quien.
- **Con el pase basta, mande o no** (27 de diciembre de 2026): nadie escribe otra clave aquí. La sesión de `gerencia` y `dueno` dura 12 horas y se renueva con un pase nuevo. Quien ya tenía clave la usa solo en «Soy de Gerencia y no puedo entrar por ahí», para cuando la app central no responde; ya no se crean nuevas.
- Al quitarle el acceso a alguien se corta su sesión, se cierra su turno y lo que tenía queda para el relevo (`soltar`).
- Los avisos salen por la app central (`avisarPorCentral`); si esa persona no tiene ahí un teléfono, por el suyo. Dentro del marco no se ven salir, instalar ni activar avisos (`componentes/dentro.tsx`).
- **Sin `CENTRAL_URL` la Torre funciona sola**, con sus PIN y sus claves. Es la forma de volver atrás y no se rompe.
- `lib/protocolo.mjs` es el mismo archivo en todas las aplicaciones: no se cambia solo aquí.
- El puesto que viene de la app central sugiere las áreas (`puestos` en el rubro), solo mientras la persona no tenga ninguna.

## Reglas
- Código, textos y documentación en español. Los imports llevan extensión.
- `nucleo/` no conoce la industria: nada de «hotel» ahí. Lo propio de un rubro va en `rubros/`.
- Fechas, dinero, cantidades y estados los decide el código, nunca la IA.
- Las garantías van en la base: sin doble reserva, bitácora inmutable, empresas aisladas.
- Si cambia `nucleo/` o `drizzle/`, corre `npm test` y también `npm run test:postgres`. Si cambian los avisos, lee la conversación completa con `VER=1 npx tsx --test tests/jornada.test.mts`.
- Está en producción: antes de desplegar, respaldo de la base y todas las pruebas, también las de la app central. No hacer push ni desplegar sin que lo pidan.
