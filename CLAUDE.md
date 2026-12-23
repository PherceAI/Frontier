# Torre de Control

Lee `README.md`, `PRODUCT.md` y `DESIGN.md`. El plan completo está en `docs/05-plan-por-fases.md`.

## Estado (22 de diciembre de 2026)
- Fases 1 y 2 funcionando en local. Sin desplegar y sin repositorio remoto. De la Fase 2 falta probar el push en teléfonos reales (exige HTTPS) y el despliegue.
- Centro de mando rehecho en `/panel`: eventos y grupos que se hospedan (`clase`), 11 áreas, recorrido por etapas y de lo acordado a las tareas (`nucleo/mando.ts`, `nucleo/etapas.ts`).
- Órdenes de compra: sin empezar. Esperan los ejemplos de la persona.
- Las proporciones del hotel (1 camarero por 15 personas, 2 toallas por huésped) son supuestos: están en `rubros/hotel-eventos.ts` y la persona las confirmará.
- Torre habla con reglas (`nucleo/vigia.ts`). No presentarla como IA hasta la Fase 3.
- Fases 3 (IA con Gemini) y 4 (cierre): cada una espera el visto bueno de la persona.

## Reglas
- Código, textos y documentación en español. Los imports llevan extensión.
- `nucleo/` no conoce la industria: nada de «hotel» ahí. Lo propio de un rubro va en `rubros/`.
- Fechas, dinero, cantidades y estados los decide el código, nunca la IA.
- Las garantías van en la base: sin doble reserva, bitácora inmutable, empresas aisladas.
- Si cambia `nucleo/` o `drizzle/`, corre `npm test` y también `npm run test:postgres`.
- Commits locales. No hacer push ni desplegar sin que lo pidan.
