CREATE TABLE "avisos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"clave" text NOT NULL,
	"empresa_id" uuid NOT NULL,
	"usuario_id" uuid NOT NULL,
	"operacion_id" uuid,
	"tarea_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"nivel" integer NOT NULL,
	"titulo" text NOT NULL,
	"texto" text NOT NULL,
	"creado_en" timestamp with time zone NOT NULL,
	"enviar_desde" timestamp with time zone NOT NULL,
	"intentos" integer DEFAULT 0 NOT NULL,
	"enviado_en" timestamp with time zone,
	"leido_en" timestamp with time zone,
	"error" text,
	CONSTRAINT "avisos_clave_unique" UNIQUE("clave"),
	CONSTRAINT "avisos_nivel" CHECK ("avisos"."nivel" between 1 and 3)
);
--> statement-breakpoint
CREATE TABLE "push_suscripciones" (
	"endpoint" text PRIMARY KEY NOT NULL,
	"empresa_id" uuid NOT NULL,
	"usuario_id" uuid NOT NULL,
	"claves" jsonb NOT NULL,
	"creada_en" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "empresas" ADD COLUMN "revisada_en" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "tareas" ADD COLUMN "cambio" text;--> statement-breakpoint
ALTER TABLE "avisos" ADD CONSTRAINT "avisos_empresa_id_usuario_id_usuarios_empresa_id_id_fk" FOREIGN KEY ("empresa_id","usuario_id") REFERENCES "public"."usuarios"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "push_suscripciones" ADD CONSTRAINT "push_suscripciones_empresa_id_usuario_id_usuarios_empresa_id_id_fk" FOREIGN KEY ("empresa_id","usuario_id") REFERENCES "public"."usuarios"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "avisos_por_enviar" ON "avisos" USING btree ("enviar_desde") WHERE "avisos"."enviado_en" is null;--> statement-breakpoint
CREATE INDEX "avisos_de_persona" ON "avisos" USING btree ("usuario_id","creado_en");