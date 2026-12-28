# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack
Next.js 15, React 19, TypeScript, Tailwind 4, Drizzle y Postgres (PGlite en local). Despliegue previsto en Coolify. Aprobado en el plan del 7 de diciembre de 2026.

## Users
- **Empleado operativo** (recepción, habitaciones, limpieza, salones, audio, cocina, restaurante, bodega, lavandería, mantenimiento): de pie, con el teléfono en una mano y poco tiempo. Quiere saber qué le toca y pedir ayuda sin quedar mal.
- **Gerencia / coordinación**: en un PC la mayor parte del día. Agenda, confirma, destraba y reasigna.
- **Dueño**: mira desde el teléfono o el PC, a veces fuera de la empresa. Quiere saber en 15 segundos si puede estar tranquilo.

## Product Purpose
Avisar antes de que una operación falle. Cada compromiso, cambio, excepción o entrega tiene responsable, hora y rastro. El éxito es que un faltante se descubra con tres días de margen y no el día del evento.

## Positioning
Un coordinador inteligente que siempre está pendiente de la operación. Acompaña al dueño, al equipo y al negocio para que los problemas se resuelvan antes de que pesen. Se valida primero en hoteles, pero no es un software para hoteles: nada en la marca ni en la entrada debe hablar solo de ese rubro.

Una línea de una cotización («micrófono», «150 personas») se convierte sola en tareas con hora, área y prueba de cumplimiento. El sistema vigila esas tareas; no espera a que alguien se acuerde. Llega hasta el segundo grado: si hay micrófono, alguien revisa las pilas.

Un solo lugar coordina a todas las áreas a la vez y responde quién hace qué, qué se acordó con el cliente y cuánto falta por cobrar. **Se escribe una vez, al cotizar:** el cuaderno, lo que acepta el cliente, la orden de cocina y las tareas son vistas de los mismos datos.

Lo grande va por dentro. Quien la usa ve una pregunta a la vez y un solo botón: si una pantalla marea, nadie la adopta, por bueno que sea el código.

El equipo se coordina en ella: alguien pide, a una sola persona se le pregunta, y siempre hay un nombre. Todos ven el calendario de eventos, sin precios.

Es el **ente central** de una empresa que trabaja con aplicaciones pequeñas, una por área. Cada aplicación hace bien lo suyo y le cuenta a Torre cómo va; Torre junta todo, lo muestra al momento y lo convierte en órdenes con responsable. Quien manda siente que está en la sala de control; quien trabaja, que tiene a alguien al lado.

## Operating Context
- Hoy la operación vive en chats de WhatsApp, llamadas y acuerdos verbales.
- El personal rota: las tareas son del área, y en cada momento una persona responde por ellas. Al terminar el turno pasan a quien sigue.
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
- Aspecto: claro, premium y profesional, visual antes que textual: blanco, negro y el naranja, que es el color de Torre. Las demás aplicaciones de la empresa comparten la forma y cada una tiene su color. Torre se siente presente en cada pantalla. Ni videojuego ni plano. Ver `DESIGN.md`.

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
