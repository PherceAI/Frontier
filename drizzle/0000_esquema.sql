CREATE TABLE "areas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid NOT NULL,
	"clave" text NOT NULL,
	"nombre" text NOT NULL,
	"orden" integer DEFAULT 0 NOT NULL,
	"activa" boolean DEFAULT true NOT NULL,
	CONSTRAINT "areas_empresaId_clave_unique" UNIQUE("empresa_id","clave"),
	CONSTRAINT "areas_empresaId_id_unique" UNIQUE("empresa_id","id")
);
--> statement-breakpoint
CREATE TABLE "bitacora" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"empresa_id" uuid NOT NULL,
	"operacion_id" uuid,
	"tarea_id" uuid,
	"actor_id" uuid,
	"actor_nombre" text NOT NULL,
	"accion" text NOT NULL,
	"detalle" jsonb NOT NULL,
	"en" timestamp with time zone NOT NULL,
	"huella_anterior" text NOT NULL,
	"huella" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bloqueos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid NOT NULL,
	"tarea_id" uuid NOT NULL,
	"motivo" text NOT NULL,
	"faltante" integer,
	"reportado_por" uuid NOT NULL,
	"reportado_en" timestamp with time zone NOT NULL,
	"resuelto_por" uuid,
	"resuelto_en" timestamp with time zone,
	"solucion" text
);
--> statement-breakpoint
CREATE TABLE "categorias_item" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid NOT NULL,
	"clave" text NOT NULL,
	"nombre" text NOT NULL,
	"sinonimos" text[] DEFAULT '{}'::text[] NOT NULL,
	"orden" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "categorias_item_empresaId_clave_unique" UNIQUE("empresa_id","clave")
);
--> statement-breakpoint
CREATE TABLE "empresas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"codigo" text NOT NULL,
	"nombre" text NOT NULL,
	"rubro" text NOT NULL,
	"zona_horaria" text DEFAULT 'America/Guayaquil' NOT NULL,
	"vocabulario" jsonb NOT NULL,
	"politicas" jsonb NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "empresas_codigo_unique" UNIQUE("codigo")
);
--> statement-breakpoint
CREATE TABLE "enlaces_magicos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid NOT NULL,
	"usuario_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"expira_en" timestamp with time zone NOT NULL,
	"usado_en" timestamp with time zone,
	CONSTRAINT "enlaces_magicos_tokenHash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "evidencias" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid NOT NULL,
	"tarea_id" uuid NOT NULL,
	"archivo" text NOT NULL,
	"tipo" text NOT NULL,
	"bytes" integer NOT NULL,
	"subida_por" uuid NOT NULL,
	"subida_en" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "excepciones" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid NOT NULL,
	"operacion_id" uuid NOT NULL,
	"tipo" text NOT NULL,
	"motivo" text NOT NULL,
	"estado" text NOT NULL,
	"solicitada_por" uuid NOT NULL,
	"solicitada_en" timestamp with time zone NOT NULL,
	"resuelta_por" uuid,
	"resuelta_en" timestamp with time zone,
	"nota" text
);
--> statement-breakpoint
CREATE TABLE "operacion_versiones" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid NOT NULL,
	"operacion_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"datos" jsonb NOT NULL,
	"motivo" text,
	"creado_por" uuid NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "operacion_versiones_operacionId_version_unique" UNIQUE("operacion_id","version")
);
--> statement-breakpoint
CREATE TABLE "operaciones" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid NOT NULL,
	"numero" integer NOT NULL,
	"titulo" text NOT NULL,
	"cliente" text NOT NULL,
	"contacto" text,
	"estado" text NOT NULL,
	"inicio" timestamp with time zone NOT NULL,
	"fin" timestamp with time zone NOT NULL,
	"cantidad" integer NOT NULL,
	"total_centavos" integer DEFAULT 0 NOT NULL,
	"version_actual" integer DEFAULT 1 NOT NULL,
	"expira_en" timestamp with time zone,
	"confirmada_en" timestamp with time zone,
	"confirmada_via" text,
	"creado_por" uuid NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "operaciones_empresaId_numero_unique" UNIQUE("empresa_id","numero"),
	CONSTRAINT "operaciones_empresaId_id_unique" UNIQUE("empresa_id","id"),
	CONSTRAINT "operaciones_estado" CHECK ("operaciones"."estado" in ('borrador','tentativa','confirmada','en_ejecucion','por_liquidar','cerrada','expirada','cancelada')),
	CONSTRAINT "operaciones_horario" CHECK ("operaciones"."fin" > "operaciones"."inicio"),
	CONSTRAINT "operaciones_cantidad" CHECK ("operaciones"."cantidad" > 0),
	CONSTRAINT "operaciones_total" CHECK ("operaciones"."total_centavos" >= 0)
);
--> statement-breakpoint
CREATE TABLE "pagos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid NOT NULL,
	"operacion_id" uuid NOT NULL,
	"monto_centavos" integer NOT NULL,
	"referencia" text,
	"registrado_por" uuid NOT NULL,
	"registrado_en" timestamp with time zone NOT NULL,
	CONSTRAINT "pagos_monto" CHECK ("pagos"."monto_centavos" > 0)
);
--> statement-breakpoint
CREATE TABLE "recursos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid NOT NULL,
	"tipo" text NOT NULL,
	"nombre" text NOT NULL,
	"capacidad" integer,
	"orden" integer DEFAULT 0 NOT NULL,
	"activo" boolean DEFAULT true NOT NULL,
	CONSTRAINT "recursos_empresaId_nombre_unique" UNIQUE("empresa_id","nombre"),
	CONSTRAINT "recursos_empresaId_id_unique" UNIQUE("empresa_id","id")
);
--> statement-breakpoint
CREATE TABLE "reglas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid NOT NULL,
	"clave" text NOT NULL,
	"nombre" text NOT NULL,
	"condicion" jsonb NOT NULL,
	"tareas" jsonb NOT NULL,
	"orden" integer DEFAULT 0 NOT NULL,
	"activa" boolean DEFAULT true NOT NULL,
	CONSTRAINT "reglas_empresaId_clave_unique" UNIQUE("empresa_id","clave")
);
--> statement-breakpoint
CREATE TABLE "reservas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid NOT NULL,
	"operacion_id" uuid NOT NULL,
	"recurso_id" uuid NOT NULL,
	"desde" timestamp with time zone NOT NULL,
	"hasta" timestamp with time zone NOT NULL,
	"activa" boolean DEFAULT true NOT NULL,
	CONSTRAINT "reservas_horario" CHECK ("reservas"."hasta" > "reservas"."desde")
);
--> statement-breakpoint
CREATE TABLE "tareas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid NOT NULL,
	"operacion_id" uuid NOT NULL,
	"area_id" uuid NOT NULL,
	"clave" text NOT NULL,
	"titulo" text NOT NULL,
	"detalle" text,
	"evidencia" text NOT NULL,
	"cantidad_requerida" integer,
	"unidad" text,
	"critica" boolean DEFAULT false NOT NULL,
	"sensible_a" text[] DEFAULT '{}'::text[] NOT NULL,
	"activa_en" timestamp with time zone NOT NULL,
	"vence_en" timestamp with time zone NOT NULL,
	"margen_corto" boolean DEFAULT false NOT NULL,
	"estado" text DEFAULT 'pendiente' NOT NULL,
	"version_operacion" integer DEFAULT 1 NOT NULL,
	"tomada_por" uuid,
	"cerrada_por" uuid,
	"cerrada_en" timestamp with time zone,
	"cantidad_contada" integer,
	"nota" text,
	CONSTRAINT "tareas_operacionId_clave_unique" UNIQUE("operacion_id","clave"),
	CONSTRAINT "tareas_empresaId_id_unique" UNIQUE("empresa_id","id"),
	CONSTRAINT "tareas_estado" CHECK ("tareas"."estado" in ('pendiente','en_proceso','bloqueada','reconfirmar','verificada','cancelada')),
	CONSTRAINT "tareas_evidencia" CHECK ("tareas"."evidencia" in ('confirmacion','numero','foto'))
);
--> statement-breakpoint
CREATE TABLE "turnos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid NOT NULL,
	"usuario_id" uuid NOT NULL,
	"inicio" timestamp with time zone NOT NULL,
	"fin" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "usuario_areas" (
	"empresa_id" uuid NOT NULL,
	"usuario_id" uuid NOT NULL,
	"area_id" uuid NOT NULL,
	CONSTRAINT "usuario_areas_usuario_id_area_id_pk" PRIMARY KEY("usuario_id","area_id")
);
--> statement-breakpoint
CREATE TABLE "usuarios" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid NOT NULL,
	"nombre" text NOT NULL,
	"perfil" text NOT NULL,
	"correo" text,
	"clave_hash" text,
	"usuario" text,
	"pin_hash" text,
	"activo" boolean DEFAULT true NOT NULL,
	"sesion_version" integer DEFAULT 1 NOT NULL,
	"fallos" integer DEFAULT 0 NOT NULL,
	"bloqueado_hasta" timestamp with time zone,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "usuarios_correo_unique" UNIQUE("correo"),
	CONSTRAINT "usuarios_empresaId_usuario_unique" UNIQUE("empresa_id","usuario"),
	CONSTRAINT "usuarios_empresaId_id_unique" UNIQUE("empresa_id","id"),
	CONSTRAINT "usuarios_perfil" CHECK ("usuarios"."perfil" in ('dueno','gerencia','empleado'))
);
--> statement-breakpoint
ALTER TABLE "areas" ADD CONSTRAINT "areas_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bitacora" ADD CONSTRAINT "bitacora_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bloqueos" ADD CONSTRAINT "bloqueos_empresa_id_tarea_id_tareas_empresa_id_id_fk" FOREIGN KEY ("empresa_id","tarea_id") REFERENCES "public"."tareas"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "categorias_item" ADD CONSTRAINT "categorias_item_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "enlaces_magicos" ADD CONSTRAINT "enlaces_magicos_empresa_id_usuario_id_usuarios_empresa_id_id_fk" FOREIGN KEY ("empresa_id","usuario_id") REFERENCES "public"."usuarios"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evidencias" ADD CONSTRAINT "evidencias_empresa_id_tarea_id_tareas_empresa_id_id_fk" FOREIGN KEY ("empresa_id","tarea_id") REFERENCES "public"."tareas"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "excepciones" ADD CONSTRAINT "excepciones_empresa_id_operacion_id_operaciones_empresa_id_id_fk" FOREIGN KEY ("empresa_id","operacion_id") REFERENCES "public"."operaciones"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "operacion_versiones" ADD CONSTRAINT "operacion_versiones_empresa_id_operacion_id_operaciones_empresa_id_id_fk" FOREIGN KEY ("empresa_id","operacion_id") REFERENCES "public"."operaciones"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "operaciones" ADD CONSTRAINT "operaciones_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "operaciones" ADD CONSTRAINT "operaciones_empresa_id_creado_por_usuarios_empresa_id_id_fk" FOREIGN KEY ("empresa_id","creado_por") REFERENCES "public"."usuarios"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pagos" ADD CONSTRAINT "pagos_empresa_id_operacion_id_operaciones_empresa_id_id_fk" FOREIGN KEY ("empresa_id","operacion_id") REFERENCES "public"."operaciones"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recursos" ADD CONSTRAINT "recursos_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reglas" ADD CONSTRAINT "reglas_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reservas" ADD CONSTRAINT "reservas_empresa_id_operacion_id_operaciones_empresa_id_id_fk" FOREIGN KEY ("empresa_id","operacion_id") REFERENCES "public"."operaciones"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reservas" ADD CONSTRAINT "reservas_empresa_id_recurso_id_recursos_empresa_id_id_fk" FOREIGN KEY ("empresa_id","recurso_id") REFERENCES "public"."recursos"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tareas" ADD CONSTRAINT "tareas_empresa_id_operacion_id_operaciones_empresa_id_id_fk" FOREIGN KEY ("empresa_id","operacion_id") REFERENCES "public"."operaciones"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tareas" ADD CONSTRAINT "tareas_empresa_id_area_id_areas_empresa_id_id_fk" FOREIGN KEY ("empresa_id","area_id") REFERENCES "public"."areas"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "turnos" ADD CONSTRAINT "turnos_empresa_id_usuario_id_usuarios_empresa_id_id_fk" FOREIGN KEY ("empresa_id","usuario_id") REFERENCES "public"."usuarios"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "usuario_areas" ADD CONSTRAINT "usuario_areas_empresa_id_usuario_id_usuarios_empresa_id_id_fk" FOREIGN KEY ("empresa_id","usuario_id") REFERENCES "public"."usuarios"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "usuario_areas" ADD CONSTRAINT "usuario_areas_empresa_id_area_id_areas_empresa_id_id_fk" FOREIGN KEY ("empresa_id","area_id") REFERENCES "public"."areas"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "usuarios" ADD CONSTRAINT "usuarios_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "bitacora_por_operacion" ON "bitacora" USING btree ("empresa_id","operacion_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "bloqueo_abierto" ON "bloqueos" USING btree ("tarea_id") WHERE "bloqueos"."resuelto_en" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "excepcion_pendiente" ON "excepciones" USING btree ("operacion_id") WHERE "excepciones"."estado" = 'pendiente';--> statement-breakpoint
CREATE INDEX "operaciones_por_fecha" ON "operaciones" USING btree ("empresa_id","inicio");--> statement-breakpoint
CREATE INDEX "tareas_por_area" ON "tareas" USING btree ("empresa_id","area_id","estado","activa_en");--> statement-breakpoint
CREATE UNIQUE INDEX "turno_abierto" ON "turnos" USING btree ("usuario_id") WHERE "turnos"."fin" is null;