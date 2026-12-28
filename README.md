# Torre de Control

Avisa antes de que un evento falle. Al confirmar un evento o un grupo, cada área recibe sola sus tareas con hora y prueba de cumplimiento. El equipo se las reparte («Yo voy», «En un rato», «No puedo»), se pide cosas entre áreas y ve el calendario de eventos; Gerencia cotiza, cobra y sigue cada evento en un solo cuaderno, y el Dueño ve si puede estar tranquilo.

## Arrancar

```
npm install
npm run dev
```

Abre http://localhost:3300. No hace falta instalar una base: en local usa PGlite, guardada en `data-local/`.
La primera vez crea el Hotel Mirador, ficticio. Los accesos de demostración están en la constante `DEMO` de `lib/db/demo.ts`.
Para empezar de cero, detén el servidor y borra `data-local/`.

## Comprobar

| Comando | Qué hace |
|---|---|
| `npm test` | Pruebas del núcleo, en memoria |
| `npm run tipos` | Revisa los tipos |
| `npm run build` | Compila para producción |
| `npm run test:postgres` | 20 reservas simultáneas y restauración de un respaldo, en Postgres real (necesita Docker) |

No compiles con `npm run dev` abierto: comparten la carpeta `.next`.

## Estructura

```
nucleo/       reglas y transacciones; no conoce la industria ni usa IA
rubros/       configuración por industria (hotel de eventos; ferretería como prueba)
lib/          base de datos, sesión, fechas, dinero y fotos
app/          /entrar  /turno (Empleado)  /panel (Gerencia)  /torre (Dueño)  /c (el cliente)  /orden (la hoja de cocina)
componentes/  piezas de interfaz
docs/         los 5 entregables técnicos y el ciclo de cumplimiento
```

El sistema visual está en `DESIGN.md`.

## Producción

La empresa se crea sola la primera vez, con lo que digan las variables: así ningún dato real entra al repositorio.

| Variable | Para qué |
|---|---|
| `EMPRESA_NOMBRE` | El nombre. Sin ella no se crea nada |
| `EMPRESA_RECURSOS` | Los espacios y su capacidad: `Salón Uno: 80; Patio`. Después se cambian en Cuaderno → Salones |
| `EMPRESA_PLANO` | Dónde queda cada zona, en metros: `Terraza = terraza @ 3: 0 10 0 14; Recepción = recepcion @ 0: 0 6 7 14`. Sin ella no hay mapa del edificio. El formato, en `lib/plano.ts` |
| `EMPRESA_AREAS` | Qué áreas existen: `recepcion, cocina, bodega`. Si falta una, quién hace lo suyo: `audio>mantenimiento` |
| `CENTRAL_URL` | La app central desde la que se entra. Sin ella, la Torre funciona sola |
| `CENTRAL_NOMBRE`, `CENTRAL_MODO` | Cómo la conoce la gente, y si las dos entradas conviven (`convivir`, `avisar` o `solo`) |

`Dockerfile` listo para Coolify. Necesita `DATABASE_URL` (Postgres), `SESSION_SECRET` y un volumen en `/data` para las fotos y las llaves de notificaciones. `APP_URL` es la dirección pública: Apple la exige para entregar avisos.
Con HTTPS se instala en el teléfono como aplicación. `DEMO=1` carga el hotel ficticio y sus claves públicas: solo en servidores de prueba.
