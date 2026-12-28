# Entregable 1. Base de datos

Postgres 14 o superior. Todas las horas son `timestamptz`; todo el dinero va en centavos enteros. La columna **Fase** dice cuándo se crea cada tabla: no se crean tablas que nadie usa todavía.

## Qué es fijo y qué se configura

| Tabla | Tipo | Fase | Para qué |
|---|---|---|---|
| `empresas` | Fijo + `politicas` y `vocabulario` configurables | 1 | El tenant. Anticipo, vencimientos, cómo se llaman las cosas y qué clases de reserva maneja |
| `usuarios`, `usuario_areas`, `turnos`, `enlaces_magicos` | Fijo | 1 | Personas, áreas que cubren, quién está de turno |
| `areas` | Configurable | 1 | Roles operativos: Bodega, Cocina, Despacho… |
| `recursos` | Configurable | 1 | Lo que se puede reservar: salón, vehículo, consultorio |
| `categorias_item` | Configurable | 1 | Tipos de ítem y sus sinónimos |
| `reglas` | Configurable | 1 | Causa → tareas derivadas |
| `operaciones`, `operacion_versiones` | Fijo | 1 | El expediente y sus versiones V1, V2… |
| `reservas` | Fijo | 1 | Calendario único, con bloqueo de choques |
| `pagos`, `excepciones` | Fijo | 1 | Las dos vías para confirmar. Un pago no se borra: se anula |
| `carta` | Configurable | 2 | Los menús y extras con su precio. Cambiarla no toca lo ya cotizado |
| `tareas`, `bloqueos`, `evidencias` | Fijo | 1 | Ejecución y prueba de vida |
| `bitacora` | Fijo, inmutable | 1 | Rastro verificable |
| `push_suscripciones`, `avisos` | Fijo | 2 | Cola de notificaciones |
| `fuentes`, `numeros_dia` | Fijo | 2 | Cómo va cada aplicación conectada, y sus números de cada día para compararlos |
| `documentos` | Fijo | 3 | Cotizaciones subidas y su borrador extraído |

## Diagrama

```mermaid
erDiagram
  empresas ||--o{ areas : define
  empresas ||--o{ recursos : define
  empresas ||--o{ reglas : define
  empresas ||--o{ usuarios : tiene
  usuarios }o--o{ areas : "cubre (usuario_areas)"
  usuarios ||--o{ turnos : marca
  empresas ||--o{ operaciones : tiene
  operaciones ||--|{ operacion_versiones : "V1, V2, V3"
  operaciones ||--|{ reservas : ocupa
  recursos ||--o{ reservas : "sin cruces"
  operaciones ||--o{ pagos : recibe
  operaciones ||--o{ excepciones : solicita
  operaciones ||--o{ tareas : "explota en"
  areas ||--o{ tareas : responde
  tareas ||--o{ bloqueos : reporta
  tareas ||--o{ evidencias : prueba
  operaciones ||--o{ bitacora : "deja rastro"
  operaciones ||--o{ avisos : genera
  documentos |o--o| operaciones : origina
```

## Las cuatro garantías que da la base

### 1. Nadie reserva dos veces lo mismo

```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE reservas ADD CONSTRAINT reservas_sin_cruce
  EXCLUDE USING gist (recurso_id WITH =, tstzrange(desde, hasta, '[)') WITH &&)
  WHERE (activa);
```

`desde` y `hasta` incluyen la preparación y el retiro, no solo el evento. Dos reservas pegadas (una termina 14:00, otra empieza 14:00) no chocan. Una operación puede tener varias filas, una por recurso: así se unen dos salones.

La restricción no puede mirar el reloj, así que las tentativas vencidas se liberan al inicio de la misma transacción que reserva.

### 2. La bitácora no se edita

```sql
CREATE FUNCTION bitacora_inmutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'La bitácora es inmutable'; END $$;

CREATE TRIGGER bitacora_sin_cambios BEFORE UPDATE OR DELETE ON bitacora
  FOR EACH ROW EXECUTE FUNCTION bitacora_inmutable();
CREATE TRIGGER bitacora_sin_truncar BEFORE TRUNCATE ON bitacora
  FOR EACH STATEMENT EXECUTE FUNCTION bitacora_inmutable();
```

Un administrador de la base podría quitar el trigger. Por eso cada fila guarda `huella = sha256(huella_anterior + contenido)`: si alguien altera una fila, la cadena deja de cuadrar y `verificarBitacora()` dice desde dónde.

Límite conocido: la cadena no detecta que se borren las **últimas** filas. Se cubre copiando la última huella fuera del servidor una vez al día (pendiente, al desplegar).

### 3. Una empresa nunca toca datos de otra

Cada tabla tiene `empresa_id` y las relaciones usan claves compuestas:

```sql
FOREIGN KEY (empresa_id, operacion_id) REFERENCES operaciones (empresa_id, id)
```

Así es imposible colgar una tarea de la empresa A en un evento de la empresa B, aunque el código se equivoque. Antes del segundo cliente real se activa RLS como segunda barrera, con un usuario de base que no sea superusuario:

```sql
ALTER TABLE tareas ENABLE ROW LEVEL SECURITY;
CREATE POLICY por_empresa ON tareas
  USING (empresa_id = current_setting('app.empresa_id')::uuid);
```

### 4. Repetir no duplica

`tareas` tiene `UNIQUE (operacion_id, clave)` y `avisos` tiene `UNIQUE (clave)`. Volver a ejecutar las reglas o el vigilante no crea copias.

## SQL de las tablas

```sql
CREATE TABLE empresas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo text NOT NULL UNIQUE,            -- lo escribe el empleado al entrar: "mirador"
  nombre text NOT NULL,
  rubro text NOT NULL,
  zona_horaria text NOT NULL DEFAULT 'America/Guayaquil',
  vocabulario jsonb NOT NULL,             -- {"operacion":"Evento","recurso":"Salón","cantidad":"Personas"}
  politicas jsonb NOT NULL,               -- ver abajo
  creado_en timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE areas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES empresas,
  clave text NOT NULL, nombre text NOT NULL,
  orden int NOT NULL DEFAULT 0, activa boolean NOT NULL DEFAULT true,
  UNIQUE (empresa_id, clave), UNIQUE (empresa_id, id)
);

CREATE TABLE usuarios (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES empresas,
  nombre text NOT NULL,
  perfil text NOT NULL CHECK (perfil IN ('dueno','gerencia','empleado')),
  correo text UNIQUE, clave_hash text,    -- dueño y gerencia
  usuario text, pin_hash text,            -- empleados
  activo boolean NOT NULL DEFAULT true,
  sesion_version int NOT NULL DEFAULT 1,  -- subirla cierra todas sus sesiones
  fallos int NOT NULL DEFAULT 0, bloqueado_hasta timestamptz,
  creado_en timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, usuario), UNIQUE (empresa_id, id)
);

CREATE TABLE usuario_areas (
  empresa_id uuid NOT NULL, usuario_id uuid NOT NULL, area_id uuid NOT NULL,
  PRIMARY KEY (usuario_id, area_id),
  FOREIGN KEY (empresa_id, usuario_id) REFERENCES usuarios (empresa_id, id),
  FOREIGN KEY (empresa_id, area_id) REFERENCES areas (empresa_id, id)
);

CREATE TABLE turnos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL, usuario_id uuid NOT NULL,
  inicio timestamptz NOT NULL, fin timestamptz,
  FOREIGN KEY (empresa_id, usuario_id) REFERENCES usuarios (empresa_id, id)
);
CREATE UNIQUE INDEX turno_abierto ON turnos (usuario_id) WHERE fin IS NULL;

CREATE TABLE enlaces_magicos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL, usuario_id uuid NOT NULL,
  token_hash text NOT NULL UNIQUE, expira_en timestamptz NOT NULL, usado_en timestamptz,
  FOREIGN KEY (empresa_id, usuario_id) REFERENCES usuarios (empresa_id, id)
);

CREATE TABLE recursos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES empresas,
  tipo text NOT NULL, nombre text NOT NULL, capacidad int,
  orden int NOT NULL DEFAULT 0, activo boolean NOT NULL DEFAULT true,
  UNIQUE (empresa_id, nombre), UNIQUE (empresa_id, id)
);

CREATE TABLE categorias_item (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES empresas,
  clave text NOT NULL, nombre text NOT NULL,
  sinonimos text[] NOT NULL DEFAULT '{}', orden int NOT NULL DEFAULT 0,
  UNIQUE (empresa_id, clave)
);

CREATE TABLE reglas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES empresas,
  clave text NOT NULL, nombre text NOT NULL,
  condicion jsonb NOT NULL, tareas jsonb NOT NULL,   -- validados con Zod al guardar y al leer
  orden int NOT NULL DEFAULT 0, activa boolean NOT NULL DEFAULT true,
  UNIQUE (empresa_id, clave)
);

CREATE TABLE operaciones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES empresas,
  numero int NOT NULL,                    -- EXP-0001, por empresa
  clase text NOT NULL DEFAULT 'principal', -- tipo de reserva según el vocabulario: evento, grupo que se hospeda…
  titulo text NOT NULL, cliente text NOT NULL, contacto text,
  estado text NOT NULL CHECK (estado IN ('borrador','tentativa','confirmada','en_ejecucion',
                                         'por_liquidar','cerrada','expirada','cancelada')),
  inicio timestamptz NOT NULL, fin timestamptz NOT NULL,
  cantidad int NOT NULL CHECK (cantidad > 0),
  total_centavos int NOT NULL DEFAULT 0 CHECK (total_centavos >= 0),
  version_actual int NOT NULL DEFAULT 1,
  expira_en timestamptz,
  confirmada_en timestamptz, confirmada_via text CHECK (confirmada_via IN ('anticipo','excepcion')),
  responsable_id uuid,                    -- quien responde por el evento, de la cotización al cobro
  aceptada_version int, aceptada_en timestamptz, -- el cliente acepta una versión exacta
  creado_por uuid NOT NULL, creado_en timestamptz NOT NULL DEFAULT now(),
  CHECK (fin > inicio),
  UNIQUE (empresa_id, numero), UNIQUE (empresa_id, id)
);

CREATE TABLE operacion_versiones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL, operacion_id uuid NOT NULL, version int NOT NULL,
  datos jsonb NOT NULL,                   -- foto completa del expediente: ítems con precio y lo que traen, montaje, detalles, notas
  motivo text, creado_por uuid NOT NULL, creado_en timestamptz NOT NULL DEFAULT now(),
  UNIQUE (operacion_id, version),
  FOREIGN KEY (empresa_id, operacion_id) REFERENCES operaciones (empresa_id, id)
);

CREATE TABLE reservas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL, operacion_id uuid NOT NULL, recurso_id uuid NOT NULL,
  desde timestamptz NOT NULL, hasta timestamptz NOT NULL, activa boolean NOT NULL DEFAULT true,
  CHECK (hasta > desde),
  FOREIGN KEY (empresa_id, operacion_id) REFERENCES operaciones (empresa_id, id),
  FOREIGN KEY (empresa_id, recurso_id) REFERENCES recursos (empresa_id, id)
);

CREATE TABLE pagos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL, operacion_id uuid NOT NULL,
  monto_centavos int NOT NULL CHECK (monto_centavos > 0), referencia text,
  medio text, comprobante text, comprobante_tipo text, -- cómo pagó y su foto
  registrado_por uuid NOT NULL, registrado_en timestamptz NOT NULL,
  anulado_por uuid, anulado_en timestamptz,            -- deja de sumar, pero queda
  FOREIGN KEY (empresa_id, operacion_id) REFERENCES operaciones (empresa_id, id)
);

CREATE TABLE excepciones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL, operacion_id uuid NOT NULL,
  tipo text NOT NULL, motivo text NOT NULL,
  estado text NOT NULL CHECK (estado IN ('pendiente','aprobada','rechazada')),
  solicitada_por uuid NOT NULL, solicitada_en timestamptz NOT NULL,
  resuelta_por uuid, resuelta_en timestamptz, nota text,
  FOREIGN KEY (empresa_id, operacion_id) REFERENCES operaciones (empresa_id, id)
);
CREATE UNIQUE INDEX excepcion_pendiente ON excepciones (operacion_id) WHERE estado = 'pendiente';

CREATE TABLE tareas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL, operacion_id uuid NOT NULL, area_id uuid NOT NULL,
  clave text NOT NULL,                    -- regla + tarea + ítem: identifica al derivado entre versiones
  titulo text NOT NULL, detalle text,
  evidencia text NOT NULL CHECK (evidencia IN ('confirmacion','numero','foto')),
  cantidad_requerida int, unidad text,
  critica boolean NOT NULL DEFAULT false,
  sensible_a text[] NOT NULL DEFAULT '{}', -- campos cuyo cambio obliga a reconfirmar
  activa_en timestamptz NOT NULL, vence_en timestamptz NOT NULL, margen_corto boolean NOT NULL DEFAULT false,
  estado text NOT NULL DEFAULT 'pendiente'
    CHECK (estado IN ('pendiente','en_proceso','bloqueada','reconfirmar','verificada','cancelada')),
  version_operacion int NOT NULL DEFAULT 1,
  tomada_por uuid, cerrada_por uuid, cerrada_en timestamptz, cantidad_contada int, nota text,
  UNIQUE (operacion_id, clave), UNIQUE (empresa_id, id),
  FOREIGN KEY (empresa_id, operacion_id) REFERENCES operaciones (empresa_id, id),
  FOREIGN KEY (empresa_id, area_id) REFERENCES areas (empresa_id, id)
);
CREATE INDEX tareas_por_area ON tareas (empresa_id, area_id, estado, activa_en);

CREATE TABLE bloqueos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL, tarea_id uuid NOT NULL,
  motivo text NOT NULL, faltante int,
  reportado_por uuid NOT NULL, reportado_en timestamptz NOT NULL,
  resuelto_por uuid, resuelto_en timestamptz, solucion text,
  FOREIGN KEY (empresa_id, tarea_id) REFERENCES tareas (empresa_id, id)
);
CREATE UNIQUE INDEX bloqueo_abierto ON bloqueos (tarea_id) WHERE resuelto_en IS NULL;

CREATE TABLE evidencias (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL, tarea_id uuid NOT NULL,
  archivo text NOT NULL, tipo text NOT NULL, bytes int NOT NULL,
  subida_por uuid NOT NULL, subida_en timestamptz NOT NULL,
  FOREIGN KEY (empresa_id, tarea_id) REFERENCES tareas (empresa_id, id)
);

CREATE TABLE bitacora (
  id bigserial PRIMARY KEY,
  empresa_id uuid NOT NULL REFERENCES empresas,
  operacion_id uuid, tarea_id uuid,
  actor_id uuid, actor_nombre text NOT NULL,   -- el nombre queda aunque la persona se vaya
  accion text NOT NULL, detalle jsonb NOT NULL,
  en timestamptz NOT NULL, huella_anterior text NOT NULL, huella text NOT NULL
);

-- Fase 2
CREATE TABLE push_suscripciones (
  endpoint text PRIMARY KEY, empresa_id uuid NOT NULL, usuario_id uuid NOT NULL,
  claves jsonb NOT NULL, creada_en timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (empresa_id, usuario_id) REFERENCES usuarios (empresa_id, id)
);
CREATE TABLE avisos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clave text NOT NULL UNIQUE,             -- el hecho + el destinatario
  empresa_id uuid NOT NULL, usuario_id uuid NOT NULL, operacion_id uuid,
  tarea_ids uuid[] NOT NULL DEFAULT '{}', -- si ya están todas resueltas, no suena
  nivel integer NOT NULL CHECK (nivel BETWEEN 1 AND 3),
  titulo text NOT NULL, texto text NOT NULL, creado_en timestamptz NOT NULL,
  enviar_desde timestamptz NOT NULL, intentos integer NOT NULL DEFAULT 0,
  enviado_en timestamptz, leido_en timestamptz, error text,
  FOREIGN KEY (empresa_id, usuario_id) REFERENCES usuarios (empresa_id, id)
);
CREATE INDEX avisos_por_enviar ON avisos (enviar_desde) WHERE enviado_en IS NULL;
CREATE INDEX avisos_de_persona ON avisos (usuario_id, creado_en);
ALTER TABLE empresas ADD COLUMN revisada_en timestamptz;  -- última vuelta del vigilante
ALTER TABLE tareas ADD COLUMN cambio text;                -- «Personas: 150 → 160»

-- Fase 3
CREATE TABLE documentos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES empresas, operacion_id uuid,
  origen text NOT NULL CHECK (origen IN ('pdf','docx','imagen','texto','webhook')),
  archivo text, texto text, sha256 text NOT NULL,
  estado text NOT NULL CHECK (estado IN ('recibido','extraido','revisado','fallido')),
  borrador jsonb, modelo text, error text,
  subido_por uuid, creado_en timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, sha256)
);

-- Migración 0004: quién responde por cada tarea y si contestó.
ALTER TABLE tareas ADD COLUMN puntos text[] NOT NULL DEFAULT '{}',   -- lo que se confirma uno por uno
  ADD COLUMN tomada_en timestamptz, ADD COLUMN asignada_por uuid,    -- «Yo voy»; quién se la encargó
  ADD COLUMN pregunta_en timestamptz, ADD COLUMN respuesta_en timestamptz,
  ADD COLUMN relevo text,                                            -- nota del turno anterior
  ADD COLUMN por_revisar boolean NOT NULL DEFAULT false, ADD COLUMN revisada_por uuid, ADD COLUMN revisada_en timestamptz,
  ADD CONSTRAINT tareas_con_responsable CHECK (estado <> 'en_proceso' OR (tomada_por IS NOT NULL AND tomada_en IS NOT NULL)),
  ADD CONSTRAINT tareas_por_revisar CHECK (NOT por_revisar OR estado = 'verificada');
ALTER TABLE bloqueos ADD COLUMN atendido_por uuid, ADD COLUMN atendido_en timestamptz;  -- «Lo estoy viendo»

-- Migración 0007: los números de cada día. Lo que un día no se supo no está en «valores»; no va como cero.
CREATE TABLE numeros_dia (
  empresa_id uuid NOT NULL REFERENCES empresas(id),
  fuente text NOT NULL,                                              -- la aplicación que lo contó. Lo de la Torre se calcula al leer
  dia text NOT NULL,                                                 -- AAAA-MM-DD, en la zona de la empresa
  valores jsonb NOT NULL,                                            -- {"bajo": 155, "ciclos": 6}
  PRIMARY KEY (empresa_id, fuente, dia)
);
ALTER TABLE fuentes ADD COLUMN numeros jsonb;                        -- cómo se llama cada número y qué conviene

-- Migración 0009: coordinarse. A quién se le pregunta (tomada_por sin tomada_en) y de quién es mientras tanto (sigue_con).
ALTER TABLE tareas ADD COLUMN sigue_con uuid,                        -- dijo «yo voy» y luego «no puedo»: es suya hasta que otra persona diga que va
  ADD COLUMN no_pueden uuid[] NOT NULL DEFAULT '{}',                 -- quienes ya dijeron que no, o no contestaron
  ADD COLUMN promete_en timestamptz,                                 -- «en un rato»: la hora que prometió
  ADD COLUMN reclamos integer NOT NULL DEFAULT 0,                    -- cuántas veces dijeron «no ha llegado»
  ADD COLUMN recibida_en timestamptz;                                -- quien la pidió dijo que llegó
ALTER TABLE bloqueos ADD COLUMN sin_quien boolean NOT NULL DEFAULT false;  -- no falta nada: falta quién vaya
```

## Configuración en JSON

**`empresas.politicas`**

```json
{"anticipoPct": 50, "tentativaHoras": 48, "preparacionMin": 120, "retiroMin": 60,
 "zonaCriticaHoras": 24, "aprobadores": ["dueno"]}
```

**`reglas.condicion`**: cuatro formas, todas deterministas.

```json
{"tipo": "siempre"}
{"tipo": "item", "categoria": "audio"}
{"tipo": "cantidad", "min": 20}
{"tipo": "via", "via": "excepcion"}
```

**`reglas.tareas`**: cada derivado lleva dos horas relativas. Negativo es antes del ancla; positivo, después.

```json
[{"clave": "vasos", "area": "bodega", "titulo": "Contar vasos",
  "detalle": "Se necesitan {cantidad} para {operacion}.",
  "ancla": "inicio", "activaH": -72, "venceH": -48,
  "evidencia": "numero", "unidad": "vasos", "factor": 1,
  "critica": true, "sensibleA": ["cantidad", "horario"]}]
```
