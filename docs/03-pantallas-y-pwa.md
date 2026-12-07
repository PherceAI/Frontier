# Entregable 3. Pantallas y PWA

## Mapa

```
/entrar            Empleado: empresa + usuario + PIN   ·   Pestaña «Dueño o Gerencia»: correo + clave
/e/[token]         Enlace mágico de un solo uso

/turno             EMPLEADO   Mi Turno Hoy

/panel             GERENCIA   Necesitan tu ayuda + próximos eventos
/panel/calendario             Semana por salón
/panel/nuevo                  Formulario guiado con vista previa de tareas
/panel/eventos/[id]           Expediente: estado, pagos, tareas por área, historial
/panel/equipo                 Personas, áreas, PIN y enlaces
/panel/ajustes     (Fase 4)   Reglas, políticas y recursos

/torre             DUEÑO      Semáforo, excepciones y saldo por cobrar
/torre/salud       (Fase 4)   Áreas con más bloqueos y fallos que se repiten
```

Cada perfil entra directo a su pantalla. El Dueño también puede abrir el panel; Gerencia no aprueba excepciones salvo que la política lo permita.

## Idea visual: la franja de vuelo

Las torres de control ordenan los aviones con franjas de papel: una por vuelo, siempre con los mismos datos en el mismo lugar. Aquí cada evento es una franja: **hora · evento y salón · personas · estado por área**. Quien aprende a leer una, las lee todas.

- **Tipografía:** B612, diseñada para pantallas de cabina y pensada para leerse rápido y en pequeño.
- **Color:** fondo claro y tinta azul noche. Verde, ámbar, naranja y rojo se reservan para el estado; nunca decoran.
- **El color no va solo:** cada estado lleva icono y palabra.

## Empleado: Mi Turno Hoy

**Al abrir:** «Hola, Pepe», un botón para marcar turno y las tareas activas de sus áreas, la más urgente primero.

```
┌────────────────────────────────────┐
│ Contar vasos                       │
│ Se necesitan 150 para Congreso     │
│ Andino, viernes 18:00              │
│ Hasta mañana, 18:00                │
│ [   −   ]     [ 120 ]     [   +   ]│
│ [ Listo                          ] │
│ [ Necesito ayuda                 ] │
└────────────────────────────────────┘
```

| Situación | Qué pasa |
|---|---|
| Tarea de confirmación | Un toque en **Listo** |
| Tarea con número | Escribe lo contado. Si falta, el botón cambia a **Avisar que faltan 30** |
| Tarea con foto | **Tomar foto** abre la cámara; al elegirla se envía y se cierra |
| Necesito ayuda | Motivos rápidos (falta material, está dañado, no alcanzo) y una nota opcional |
| Gerencia destrabó | La tarea vuelve con el mensaje: «Gerencia: llegan 30 alquilados mañana a las 9» |
| Otro la cerró antes | «Ya lo cerró Pepito a las 10:42» |
| Sin tareas | «Todo al día. Lo próximo: Prueba de sonido, viernes 15:00» |
| Sin señal | Fase 1: «No se guardó, revisa tu señal» y se conserva lo escrito. Fase 4: se guarda y se envía al volver |

Las tareas futuras van plegadas y sin botones. Una prueba de sonido no se puede cerrar tres días antes.

## Gerencia

**Inicio.** Primero lo que está trabado, con quién lo reportó y un campo para responder ahí mismo. Luego las áreas con tareas y sin nadie en turno. Al final, los próximos eventos como franjas.

**Nuevo evento.** Una sola página:
1. Qué, para quién, cuándo y cuántas personas.
2. Salones. Los ocupados en ese horario aparecen desactivados y dicen por qué evento.
3. Ítems con su categoría, montaje y valor total.
4. A la derecha, en vivo, las tareas que se van a crear, agrupadas por área.

El botón dice **Reservar 48 horas**. Las tareas se crean al confirmar, no antes.

**Expediente.** Arriba, qué falta para confirmar: «Faltan $600 del anticipo», con **Registrar pago** y **Pedir excepción**. Después, tareas por área con quién cerró cada una, sus fotos y el historial completo.

**Equipo.** Alta en una línea: nombre, usuario o teléfono y área. El PIN se genera solo y se muestra una vez, junto al enlace para enviar por WhatsApp. Dar de baja es un botón con confirmación.

**Cambios (Fase 2).** Se edita el expediente y, antes de publicar, se ve el impacto: «Se vuelve a pedir confirmación a Bodega y Cocina. Audio no cambia».

**Revisión de documentos (Fase 3).** Documento a la izquierda, datos a la derecha, con los dudosos marcados.

## Dueño: 15 segundos

1. **Una frase:** «Todo en orden» o «2 eventos necesitan atención».
2. **Franjas** ordenadas por riesgo. En rojo o amarillo se lee el motivo: «Bodega: faltan 30 vasos».
3. **Excepciones por aprobar**, con motivo, monto y quién la pide. Aprobar o rechazar ahí mismo.
4. **Saldo por cobrar**, total y por evento.

Sin menú lateral y sin gráficos. El naranja de Gerencia lo ve como amarillo: todavía hay alguien resolviéndolo.

## PWA

- `manifest` con inicio en `/`, que lleva a cada quien a su pantalla.
- El service worker guarda solo iconos y archivos estáticos. **No guarda páginas ni datos**: una lista de tareas vieja es peor que un aviso de «sin señal».
- **Android:** Chrome ofrece instalar.
- **iPhone:** Compartir → Agregar a inicio, con instrucciones en pantalla. El push exige iOS 16.4 o superior y la app instalada.
- Instalar y recibir push exige HTTPS, así que se prueba al desplegar (Fase 2).
