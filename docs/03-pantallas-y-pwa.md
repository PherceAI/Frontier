# Entregable 3. Pantallas y PWA

## Mapa

```
/entrar            Empleado: empresa + usuario + PIN   ·   Pestaña «Dueño o Gerencia»: correo + clave
/e/[token]         Enlace mágico de un solo uso

/turno             EMPLEADO   Mi Turno Hoy

/panel             GERENCIA   Cuaderno: los eventos por día, el mes y el buscador
/panel/cotizar                Una pregunta por pantalla, hasta el total
/panel/eventos/[id]           Qué sigue, el dinero, lo acordado y cómo va el equipo
/panel/eventos/[id]/cambiar   El mismo recorrido, y quién se entera antes de guardar
/panel/precios                Los menús y extras con su precio
/panel/espacios               Los salones y cuántos entran
/panel/ordenes                Lo que se le encarga a alguien, y las rutinas
/panel/equipo                 Personas, áreas, PIN y enlaces
/panel/ajustes     (Fase 4)   Reglas, políticas y recursos

/orden/[id]        EMPLEADO   La orden de pedido, sin precios, para el grupo o para imprimir
/c/[token]         CLIENTE    La cotización, para aceptarla. Sin cuenta

/torre             DUEÑO      Lo próximo, decisiones, avance y quién debe
/torre/salud       (Fase 4)   Áreas con más bloqueos y fallos que se repiten
```

Cada perfil entra directo a su pantalla. El Dueño también puede abrir el panel; Gerencia no aprueba excepciones salvo que la política lo permita.

## Del cuaderno al cobro

Se escribe una vez, al cotizar. Lo demás son vistas de lo mismo.

| Se quiere saber | Dónde se ve |
|---|---|
| Qué hay ese día | Cuaderno: la lista por día o el mes. Un salón ocupado sale apagado y dice por quién |
| Dónde quedó una cotización | El buscador: por cliente, celular o número. También las vencidas y las canceladas |
| Cuánto debe | La etiqueta de cada evento. Los que ya pasaron y deben van guardados al final |
| Qué hacer ahora | Arriba del evento, una frase y un botón: enviarla, cobrar el anticipo, mandar la orden |
| Qué incluye el menú | La orden de pedido: plato por plato y a qué hora se sirve |
| Quién responde | «Responde», en el evento y al pie de la orden. Por defecto, quien cotizó |
| Quién lo hace y cómo va | «Cómo va el equipo»: cada área con sus tareas |

Al cambiar algo se lee antes de guardar quién se entera: a quien ya empezó se le avisa; quien todavía no empieza lo verá cambiado cuando le toque.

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

## Empleado: Mi turno

**Al abrir:** la cara de Torre. Si no hay nada, saluda («Buenas tardes, Pepe. ¿Qué tal? Por ahora todo tranquilo»). Si hay algo, lo pregunta. **Nunca dos preguntas a la vez**: lo demás queda guardado en «Mi día» y en «Eventos».

| Situación | Qué ve |
|---|---|
| Alguien necesita algo | «Carla necesita esto. ¿Vas tú?»: **Yo voy**, **En un rato** o **No puedo** |
| En un rato | 10, 20 o 30 minutos, solo los que caben en el plazo. A quien pidió se le dice la hora |
| No puedo | «No pasa nada. ¿Qué hacemos?»: **Busca a alguien más**, **Que vaya Nelly** o **No hay o está dañado** |
| Dijo que no puede, y nadie más ha dicho que va | «Le pregunté a Nelly. Hasta que diga que sí, sigue contigo», con **Al final voy yo** |
| Otra persona la tomó | «Nelly va por la cuna. Ya no tienes que ir» |
| Ya dijo que va | **Ya está**, y **No puedo** |
| Torre pregunta cómo va | **Sí, ya está**, **Todavía voy** o **No pude** |
| Tarea con puntos | Marca cada uno y la cierra |
| Tarea con número | Cuenta con el teclado o toca **Hay 150**. Si falta, el botón cambia a **Avisar que faltan 30** |
| Tarea con foto | **Tomar foto** abre la cámara; al elegirla se envía y la mira Gerencia |
| Está con una cosa y le piden otra | Una línea arriba, «Carla te necesita en otra cosa». No le quita lo que está haciendo |
| Gerencia destrabó | La tarea vuelve con el mensaje: «Gerencia: llegan 30 alquilados mañana a las 9» |
| Termina su turno | Ve lo que deja y escribe una nota para quien sigue |
| Cambió el evento | La tarea vuelve con «Personas: 150 → 160» |
| Sin señal | «No se guardó, revisa tu señal» y se conserva lo escrito. Fase 4: se guarda y se envía al volver |

Las tareas futuras van en «Mi día», sin botones. Una prueba de sonido no se puede cerrar tres días antes.

### Pedir algo

Una pregunta por pantalla: **¿Qué necesitas?** (o lo que más pide), **¿A quién se lo pido?** (solo si no se entiende; aprende de lo que ya se pidió antes) y **¿Para cuándo?**. El último toque lo envía. Se le pide a un área y Torre escoge a quién preguntarle.

Quien pidió ve en vivo quién lo tiene, y en «Todo lo que pasó», cada paso con su hora. Al final, «Pepe dice que ya está. ¿Llegó bien?»: **Sí, gracias** o **No ha llegado**.

### Eventos

`/turno/eventos` es el cuaderno para todo el equipo: qué toca hoy, qué viene y qué necesita cada evento, **sin un precio ni el teléfono del cliente**. Lo de hoy se ve completo, con lo que le toca a su área; lo de otros días, en una línea; el mes, detrás de un botón. Lo que no tiene anticipo dice «Sin confirmar». Al tocar un evento se abre su orden de pedido y, debajo, «Quién hace qué», área por área.

## Gerencia

**Cotizar.** Qué es, quién, qué día, a qué hora, cuántos, dónde, qué van a comer, qué más necesitan, cómo se deja y qué no hay que olvidar. Al final, todo junto con el total. Se guarda y el lugar queda apartado 48 horas. Las tareas se crean al confirmar, no antes.

**Un evento.** Arriba, lo que sigue: «Aceptó. Falta el anticipo: $600», con **Registrar un pago** (cuánto, cómo y la foto). Lo acordado, el equipo con sus fotos y todo lo que pasó van guardados. **Confirmar sin anticipo** está en «Más opciones».

**Equipo.** Alta en una línea: nombre, usuario o teléfono y área. El PIN se genera solo y se muestra una vez, junto al enlace para enviar por WhatsApp. Dar de baja es un botón con confirmación.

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
