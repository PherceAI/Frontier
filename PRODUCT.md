# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack
Next.js 15, React 19, TypeScript, Tailwind 4, Drizzle y Postgres (PGlite en local). Despliegue previsto en Coolify. Aprobado en el plan del 7 de diciembre de 2026.

## Users
- **Empleado operativo** (bodega, cocina, audio, montaje, recepción): de pie, con el teléfono en una mano y poco tiempo. Quiere saber qué le toca y pedir ayuda sin quedar mal.
- **Gerencia / coordinación**: en un PC la mayor parte del día. Agenda, confirma, destraba y reasigna.
- **Dueño**: mira desde el teléfono o el PC, a veces fuera de la empresa. Quiere saber en 15 segundos si puede estar tranquilo.

## Product Purpose
Avisar antes de que una operación falle. Cada compromiso, cambio, excepción o entrega tiene responsable, hora y rastro. El éxito es que un faltante se descubra con tres días de margen y no el día del evento.

## Positioning
Un coordinador inteligente que siempre está pendiente de la operación. Acompaña al dueño, al equipo y al negocio para que los problemas se resuelvan antes de que pesen. Se valida primero en hoteles, pero no es un software para hoteles: nada en la marca ni en la entrada debe hablar solo de ese rubro.

Una línea de una cotización («micrófono», «150 personas») se convierte sola en tareas con hora, área y prueba de cumplimiento. El sistema vigila esas tareas; no espera a que alguien se acuerde.

## Operating Context
- Hoy la operación vive en chats de WhatsApp, llamadas y acuerdos verbales.
- El personal rota: las tareas son del área, no de la persona.
- Las reglas de negocio siempre tienen excepciones (entidades públicas pagan después del evento).

## Capabilities and Constraints
- Los datos críticos (calendario, estados, cantidades, dinero) los maneja código determinista. La IA solo extrae borradores y redacta textos.
- Toda propuesta de la IA la confirma una persona.
- El núcleo no conoce la industria: hotel, ferretería o clínica son configuración.
- Fuera del MVP: ERP, facturación electrónica, lectura de chats personales, kardex en tiempo real y apps de tienda.

## Brand Commitments
- Nombre de trabajo: Torre de Control. El nombre comercial está por decidir.
- El sistema tiene presencia propia y se llama Torre: «Torre cuida 42 tareas», «Torre notó esto». Cuenta lo urgente, dice con quién hablar y también reconoce lo que salió bien.
- Se presenta como «apoyado por inteligencia artificial» cuando la Fase 3 esté activa. Hoy Torre razona con reglas; no decir que es IA todavía.
- Voz de copiloto: cercana, de tú, sin culpar. Nunca «incumpliste»; sí «¿te ayudo a destrabarlo?».
- Aspecto: premium, limpio y visual, al nivel de Vela, Pragma y Pherce, con azul corporativo como color principal. Ver `DESIGN.md`.

## Evidence on Hand
Solo hay datos de demostración (Hotel Mirador, ficticio). No existen clientes, testimonios ni métricas reales: no inventarlos.

## Product Principles
1. Aliado, no policía: se registra para respaldar al empleado, no para exhibirlo.
2. Ninguna regla es un candado: toda excepción es posible y deja rastro.
3. Lo crítico se prueba, no se marca como visto.
4. Cada persona ve solo lo que le toca.
5. Si la IA falla, la operación sigue.

## Accessibility & Inclusion
WCAG AA. Botones de al menos 48 px en el teléfono, el color nunca es la única señal y los textos usan palabras sencillas.
