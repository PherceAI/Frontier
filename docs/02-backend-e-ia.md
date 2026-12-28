# Entregable 2. Backend y procesos de IA

## Regla de separación

```
Documento ──► IA (borrador) ──► Persona confirma ──► NÚCLEO (código) ──► Base de datos
                                                        │
                                     Vigilante (código) ┴► IA (redacta) ──► Push
```

La IA nunca escribe en tablas operativas. Entrega un borrador o un texto, y ambos tienen respaldo sin IA.

## Servicios del núcleo

Cada función recibe un contexto `{db, empresaId, actor, ahora}`. Sin empresa no se puede llamar a ninguna, y `ahora` es inyectable para probar el tiempo.

| Módulo | Funciones | Regla principal |
|---|---|---|
| `reservas` | `reservar`, `liberarVencidas`, `cancelar` | Reserva todo o nada; el choque dice quién ocupa el recurso |
| `confirmacion` | `registrarPago`, `anularPago`, `pedirExcepcion`, `resolverExcepcion` | Confirma al llegar al anticipo o al aprobarse la excepción. El mismo pago enviado dos veces se guarda una |
| `cotizacion` | `exigirCuadre`, `vistaCliente`, `aceptar`, `cambiarResponsable` | El total es la suma de las líneas. El cliente acepta una versión exacta |
| `carta` | `cartaDe`, `guardarEnCarta`, `quitarDeCarta` | Se llena sola al cotizar |
| `cuaderno` | `loQueViene`, `loQueHayEntre`, `loQueSeDebe`, `buscarEnCuaderno` | Lleva dinero: solo Gerencia y Dirección |
| `orden` | `ordenDe` | Nunca lleva precios. Un empleado la ve si tiene una tarea en ese evento |
| `reglas` | `explotar` (pura) | Mismas entradas, mismas tareas |
| `tareas` | `tomar`, `cerrar`, `reportar`, `destrabar` | Sin evidencia válida no se cierra |
| `semaforo` | `nivelTarea`, `nivelOperacion` (puras) | Se calcula al leer, nunca se guarda |
| `bitacora` | `registrar`, `verificarBitacora` | Dentro de la misma transacción que el cambio |
| `versiones` | `comparar` y `planear` (puras), `prever`, `publicarVersion` | El diff lo hace el código; `prever` muestra el efecto sin guardar |
| `avisos` | `avisar`, `repartir`, `misAvisos`, `suscribir` | El mismo hecho llega una sola vez a cada persona |
| `vigilante` | `revisar`, `recordar` | Repetir la vuelta no repite avisos |

Las escrituras de una misma empresa se serializan con `pg_advisory_xact_lock`. A la escala de un hotel no se nota, y mantiene íntegra la cadena de huellas.

**Reserva vencida que se paga tarde:** si el recurso sigue libre, se reactiva sola al confirmar. Si ya lo tomó otro evento, se avisa cuál y no se registra nada.

## Endpoints

Las pantallas usan acciones del servidor de Next.js. Estas rutas son la misma lógica para integraciones y archivos. Las de integración se construyen cuando exista quien las use.

| Método y ruta | Quién | Qué hace | Fase |
|---|---|---|---|
| `POST /api/operaciones` | Gerencia | Crea una reserva tentativa. 409 si hay choque | Al integrar |
| `POST /api/operaciones/:id/pagos` | Gerencia | Registra un pago y confirma si alcanza | Al integrar |
| `POST /api/operaciones/:id/excepciones` | Gerencia | Pide una excepción | Al integrar |
| `POST /api/excepciones/:id/resolver` | Aprobador | Aprueba o rechaza | Al integrar |
| `POST /api/operaciones/:id/versiones` | Gerencia | Publica V N+1 | Al integrar |
| `POST /api/tareas/:id/cerrar` y `/reportar` | Área | Cierra con evidencia o pide ayuda. Cabecera `Idempotency-Key` | Al integrar |
| `GET /api/evidencias/:id` | Misma empresa | Foto de evidencia, con sesión | 1 |
| `GET /api/comprobantes/:id` | Gerencia y Dueño | Foto de un comprobante de pago | 2 |
| `GET /api/salud` | Público | Estado de la app y la base | 1 |
| `GET /api/push` | Público | Llave pública para activar avisos. El teléfono se registra con una acción del servidor | 2 |
| `POST /api/documentos` | Gerencia | Sube una cotización y devuelve el borrador | 3 |
| `POST /api/entrada/:conector` | Firma HMAC | Webhook, WhatsApp Business o ERP: crea un `documento`, nunca una operación | Futuro |

El último es el punto de extensión: un conector nuevo solo aprende a crear un `documento`. El resto del flujo es igual, con revisión humana incluida.

## Ingesta de documentos (Fase 3)

1. **Recibir.** Máximo 10 MB. Se comprueba el tipo real del archivo, no la extensión. El `sha256` evita procesar dos veces lo mismo.
2. **Preparar.** PDF e imagen van directo al modelo. Word se pasa a texto con `mammoth`. El texto pegado va tal cual.
3. **Extraer.** Gemini responde JSON con esquema obligatorio; luego Zod lo valida otra vez. Si no valida, un solo reintento con el error. Si vuelve a fallar, se abre el formulario con lo que se haya podido leer.
4. **Comprobar con código.** Fecha pasada, fin antes del inicio, capacidad del recurso, choque en el calendario, suma de ítems distinta del total.
5. **Revisar.** Documento a la izquierda, formulario a la derecha. Los campos dudosos o vacíos se marcan y el foco va al primero.
6. **Publicar.** La persona confirma y se llama al mismo `reservar()` del formulario manual.

```ts
const Borrador = z.object({
  titulo: Campo(z.string()), cliente: Campo(z.string()), contacto: Campo(z.string()),
  fecha: Campo(z.iso.date()), horaInicio: Campo(Hora), horaFin: Campo(Hora),
  cantidad: Campo(z.int().positive()), montaje: Campo(z.string()),
  totalCentavos: Campo(z.int().nonnegative()), condicionesPago: Campo(z.string()),
  items: z.array(z.object({descripcion: z.string(), cantidad: z.int().positive(),
                           categoria: z.string().nullable(), cita: z.string()})),
  observaciones: z.array(z.string()),
});
// Campo(T) = {valor: T | null, cita: string | null, dudoso: boolean}
```

`cita` es el fragmento del documento del que salió el dato. Si la cita no aparece en el texto original, el campo se marca como dudoso: es la defensa contra datos inventados.

### Seguridad y privacidad
- **Instrucciones escondidas.** El documento es dato, no orden. El modelo no tiene herramientas y solo puede devolver el esquema. Lo peor posible es un borrador incorrecto, que una persona revisa.
- **Datos de clientes.** Se envía solo el documento. Antes de usar cotizaciones reales hay que usar una clave de Gemini con facturación y revisar sus términos vigentes: el plan gratuito puede permitir que Google use el contenido para mejorar sus productos.
- **Retención.** Documentos y fotos viven en el servidor, fuera de la carpeta pública, y se sirven solo con sesión. Plazo de borrado configurable; propuesta inicial: 12 meses.

## Diff entre versiones

`comparar(anterior, nueva)` devuelve cambios tipados, sin IA:

```json
[{"campo": "cantidad", "antes": 120, "despues": 150},
 {"campo": "montaje", "antes": "auditorio", "despues": "escuela"}]
```

Después, en una sola transacción:

1. Se mueven las reservas. Si el nuevo horario choca, no cambia nada.
2. Se vuelven a ejecutar las reglas y se cruzan por `clave`:
   - tarea nueva → se crea;
   - tarea que ya no aplica → `cancelada`;
   - tarea cuyo `sensible_a` incluye un campo cambiado → `reconfirmar`, con cantidades y horas nuevas;
   - si lo ya contado alcanza para la cantidad nueva, sigue verificada y no se molesta a nadie;
   - si estaba trabada por un faltante, el número se recalcula solo: «faltan 30» pasa a «faltan 40»;
   - el resto no se toca y esa área no recibe nada.
3. Se avisa solo a las áreas afectadas. La IA redacta el resumen a partir del diff; si falla, se usa una plantilla: «Cambió Personas: 120 → 150».

## Vigilante

Da una vuelta por minuto dentro de la app (`lib/vigilante.ts`) y otra después de cada acción, así un faltante llega a Gerencia en el momento. Varias instancias a la vez no estorban: las transacciones de una empresa se serializan y las claves de los avisos son únicas.

| Nivel | Cuándo | A quién |
|---|---|---|
| 1 Aliado | La tarea se activa, o queda un tercio del plazo | Personas en turno del área. Si no hay nadie, toda el área |
| 2 Operativo | Bloqueo reportado, tarea vencida o nadie en turno con tareas activas | Gerencia |
| 3 Crítico | Bloqueo o tarea crítica vencida dentro de la zona crítica | Dueño y Gerencia |

En cada vuelta también libera tentativas vencidas, pasa los eventos a `en_ejecucion` y `por_liquidar`, y guarda la hora de revisión. La Torre muestra «última revisión hace X min» y se pone en rojo si pasan 15.

**Cola de avisos.** El vigilante inserta en `avisos` con clave única, así que repetir no duplica. Un repartidor toma filas con `FOR UPDATE SKIP LOCKED` y, en el mismo paso, deja programado el reintento: si el servidor se apaga a la mitad, el aviso sale después. Reintenta a 1, 5 y 15 minutos. No suena lo ya leído, lo ya resuelto ni lo de hace más de 24 horas. Un teléfono que responde 404 o 410 se olvida. Los textos son plantillas; en la Fase 3 podrá redactarlos la IA.

**Sin ruido.** Si a alguien se le acaba de escribir por un evento, el recordatorio de plazo espera media hora. «Preguntar al área» y «Preguntar a Gerencia» salen como máximo una vez por hora.

**Horas de silencio.** De 21:00 a 7:00 no se molesta a quien no está en turno. El nivel 3 siempre pasa.

**El push no es la única vía.** Puede no llegar, sobre todo en iPhone sin la app instalada. Todo aviso también aparece dentro de la app.

## Acceso

- **Dueño y Gerencia:** correo y clave (scrypt). Sesión de 12 horas.
- **Empleado:** código de empresa, usuario corto o teléfono, y PIN de 4 dígitos. Sesión de 30 días.
- **Contra adivinar el PIN:** 5 fallos bloquean la cuenta 15 minutos, y el conteo vive en la base, así que reiniciar el servidor no lo borra.
- **Enlace mágico:** un solo uso, 24 horas; en la base solo se guarda su hash.
- **Baja inmediata:** en cada petición se consulta al usuario. Desactivarlo corta el acceso en el siguiente toque.
