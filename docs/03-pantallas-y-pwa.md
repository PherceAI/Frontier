# Entregable 3. Pantallas y PWA

## Mapa

```
/entrar            Empleado: empresa + usuario + PIN   ·   Pestaña «Dueño o Gerencia»: correo + clave
/e/[token]         Enlace mágico de un solo uso

/turno             EMPLEADO   Mi Turno Hoy

/panel             GERENCIA   Centro de mando: lo próximo, los días que vienen, todas las áreas y lo que hay que resolver
/panel/calendario             Semana por salón; los grupos cruzan los días que se quedan
/panel/nuevo                  Formulario guiado con vista previa de tareas
/panel/eventos/[id]           Expediente: estado, pagos, tareas por área, historial
/panel/eventos/[id]/cambiar   Cambiar algo y ver a quién afecta antes de publicar
/panel/equipo                 Personas, áreas, PIN y enlaces
/panel/ajustes     (Fase 4)   Reglas, políticas y recursos

/torre             DUEÑO      Lo próximo, decisiones, avance y quién debe
/torre/salud       (Fase 4)   Áreas con más bloqueos y fallos que se repiten
```

Cada perfil entra directo a su pantalla. El Dueño también puede abrir el panel; Gerencia no aprueba excepciones salvo que la política lo permita.

## Centro de mando

Todo está conectado. Al elegir una reserva, el avance, el cobro y las áreas muestran solo lo suyo; al lado se ve lo acordado con el cliente y qué tareas salieron de cada cosa. Al elegir un área se ven sus tareas y quién está.

| Se quiere saber | Dónde se ve |
|---|---|
| En qué va una reserva | Apartado → Preparando → Listo → En curso → Cobrado |
| Qué se acordó y quién lo hace | «Lo acordado»: cada cosa con sus tareas y su área. Si nadie la tiene, dice «Sin encargado» |
| Qué está frenado | «Por resolver», de lo más urgente a lo menos: ayudas, atrasos, tareas sin respuesta y fotos por mirar. Cada una se resuelve ahí mismo |
| Quién responde por cada tarea | Su nombre y hace cuánto contestó. Se le pasa a otra persona con un toque |
| Quién no ha pagado | «Por cobrar» y, en Dirección, «Quién debe» |
| Qué ha pasado | «Actividad», con lo que hizo cada persona y lo que hizo el sistema solo |

La idea visual es una: lo lleno está hecho y lo rayado falta. El detalle está en `DESIGN.md`.

## Torre, la presencia que acompaña

Torre lee la operación cada vez que alguien abre su pantalla y cuenta hasta cuatro cosas, de lo más grave a lo que salió bien:

| Qué nota | A quién se lo cuenta |
|---|---|
| Tareas fuera de hora, o con plazo en menos de 3 horas | Dueño y Gerencia |
| Una reserva que pierde su lugar en menos de 24 horas | Dueño y Gerencia |
| Un aviso sin respuesta por más de 30 minutos | Dueño |
| Áreas con tareas activas y nadie en turno | Dueño (Gerencia lo ve en su propia lista) |
| Tareas cerradas en las últimas 24 horas | Dueño y Gerencia |

Cada nota se puede resolver ahí mismo: **Preguntar al área** o **Preguntar a Gerencia** les manda un aviso. Son reglas, no IA; en la Fase 3 la IA las redactará mejor, sin decidir nada.

Lo que no puede esperar a que alguien abra la app sale como aviso: queda en la campana y, si la persona lo activó, suena en su teléfono.

## Empleado: Mi Turno Hoy

**Al abrir:** «Hola, Pepe», un interruptor para el turno y **una sola tarea**, la más urgente. Arriba qué hacer y cuánto tiempo queda; abajo con qué responder: teclado grande, cámara o un botón. Con las flechas pasa a otra y con «1 de 8» ve la lista completa.

| Situación | Qué pasa |
|---|---|
| Nadie la tiene | **Yo me encargo**, **No puedo** o **Ya está hecha**. Si son varias del mismo evento, se toman juntas |
| Se la encargaron | «Gabriel te la encargó. Confirma para que sepa que cuenta contigo» |
| La Torre pregunta cómo va | **Voy bien**, sin salir de la tarea |
| Tarea de confirmación | Marca cada punto («Pilas nuevas puestas») y luego **Marcar como lista** |
| Tarea con número | Cuenta con el teclado o toca **Hay 150**. Si falta, el botón cambia a **Avisar que faltan 30** |
| Tarea con foto | **Tomar foto** abre la cámara; al elegirla se envía y la mira Gerencia. Si falta algo, vuelve con lo que hay que corregir |
| Necesito ayuda | Motivos rápidos (falta material, está dañado, no alcanzo) y una nota opcional |
| Gerencia destrabó | La tarea vuelve con el mensaje: «Gerencia: llegan 30 alquilados mañana a las 9» |
| Termina su turno | Ve lo que deja y escribe una nota para quien sigue |
| Otro la cerró antes | «Ya lo cerró Pepito a las 10:42» |
| Sin tareas | «Todo al día. Lo próximo: Prueba de sonido, viernes 15:00» |
| Sin señal | Fase 1: «No se guardó, revisa tu señal» y se conserva lo escrito. Fase 4: se guarda y se envía al volver |
| Cambió el evento | La tarea vuelve con «Personas: 150 → 160» |

Las tareas futuras van en la lista, sin botones. Una prueba de sonido no se puede cerrar tres días antes.

## Gerencia

**Inicio.** La línea de 72 horas: un carril por evento, cada pieza donde vence. Después lo que está trabado, con quién lo reportó y respuestas listas («Compramos los 8»). Al lado, quién está en turno en cada área. Al final, los eventos como pases de abordar.

**Nuevo evento.** Una sola página:
1. Qué, para quién, cuándo y cuántas personas.
2. Salones. Los ocupados en ese horario aparecen desactivados y dicen por qué evento.
3. Ítems con su categoría, montaje y valor total.
4. A la derecha, en vivo, las tareas que se van a crear, agrupadas por área.

El botón dice **Reservar 48 horas**. Las tareas se crean al confirmar, no antes.

**Expediente.** Arriba, qué falta para confirmar: «Faltan $600 del anticipo», con **Registrar pago** y **Pedir excepción**. Después, tareas por área con quién cerró cada una, sus fotos y el historial completo.

**Equipo.** Alta en una línea: nombre, usuario o teléfono y área. El PIN se genera solo y se muestra una vez, junto al enlace para enviar por WhatsApp. Dar de baja es un botón con confirmación.

**Cambios.** Se edita el expediente y, antes de publicar, se ve el impacto por área: quién revisa otra vez, qué se suma, qué ya no hace falta y quién sigue igual y no recibe nada.

**Revisión de documentos (Fase 3).** Documento a la izquierda, datos a la derecha, con los dudosos marcados.

## Dueño: 15 segundos

1. **Una frase** con su causa: «Tu equipo resuelve 2 cosas. Bodega: faltan 40 vasos».
2. **La cuenta regresiva** de lo próximo, con una luz por tarea.
3. **Lo que espera su decisión**, con motivo, monto y quién lo pide.
4. **Saldo por cobrar**, total y por evento.

Sin menú lateral. El naranja de Gerencia lo ve como amarillo: todavía hay alguien resolviéndolo.

## PWA

- `manifest` con inicio en `/`, que lleva a cada quien a su pantalla.
- El service worker guarda solo iconos y archivos estáticos. **No guarda páginas ni datos**: una lista de tareas vieja es peor que un aviso de «sin señal».
- **Android:** Chrome ofrece instalar.
- **iPhone:** Compartir → Agregar a inicio, con instrucciones en pantalla. El push exige iOS 16.4 o superior y la app instalada.
- Instalar y recibir push exige HTTPS, así que se prueba al desplegar (Fase 2).
