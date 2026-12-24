# Torre de Control

Lee `README.md`, `PRODUCT.md` y `DESIGN.md`. El plan completo está en `docs/05-plan-por-fases.md`.

## Estado (23 de diciembre de 2026)
- Fases 1 y 2 publicadas. El código está en GitHub: `PherceAI/Frontier`, rama `main` (repositorio público: nada de datos reales ni claves). El nombre, los espacios y las áreas de la empresa viven en las variables del servidor (`lib/db/empresa.ts`).
- **Conectada a la app central de la empresa** (`lib/central.ts`, `nucleo/central.ts`, `/api/central/…`): una sola puerta desde la que se decide quién entra y con qué perfil. Falta verla en teléfonos reales, con avisos de verdad.
- Centro de mando rehecho en `/panel`: eventos y grupos que se hospedan (`clase`), 11 áreas, recorrido por etapas y de lo acordado a las tareas (`nucleo/mando.ts`, `nucleo/etapas.ts`).
- Comunicación y cumplimiento (`nucleo/cumplimiento.ts`, `nucleo/vigilante.ts`): la Torre pregunta, espera respuesta, insiste y sube. Lee `docs/06-ciclo-de-cumplimiento.md` antes de tocar avisos o tareas.
- Órdenes de compra: sin empezar. Esperan los ejemplos de la persona.
- Las proporciones del hotel (1 camarero por 15 personas, 2 toallas por huésped), los `puntos` de cada tarea y los tiempos de espera son supuestos: la persona los confirmará.
- Torre habla con reglas (`nucleo/vigia.ts`). No presentarla como IA hasta la Fase 3.
- Fases 3 (IA con Gemini) y 4 (cierre): cada una espera el visto bueno de la persona.

## La puerta única
- Con `CENTRAL_URL`, **quién entra se decide allá**, no aquí: Equipo no agrega, no da PIN ni da de baja (las acciones también se niegan en el servidor). Aquí se organiza: qué áreas cubre cada quien.
- `empleado` entra directo con el pase. `gerencia` y `dueno` escriben además su clave de Torre; la crean la primera vez. Si la olvidan, se les quita y se les devuelve la Torre en la app central.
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
