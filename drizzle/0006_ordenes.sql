CREATE TABLE "fuentes" (
	"empresa_id" uuid NOT NULL,
	"clave" text NOT NULL,
	"nombre" text NOT NULL,
	"color" text NOT NULL,
	"url" text,
	"area_clave" text,
	"orden" integer DEFAULT 0 NOT NULL,
	"pulso" jsonb,
	"vista_en" timestamp with time zone,
	"revisada_en" timestamp with time zone NOT NULL,
	"error" text,
	CONSTRAINT "fuentes_empresa_id_clave_pk" PRIMARY KEY("empresa_id","clave")
);
--> statement-breakpoint
CREATE TABLE "rutinas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid NOT NULL,
	"area_id" uuid NOT NULL,
	"usuario_id" uuid,
	"titulo" text NOT NULL,
	"detalle" text,
	"evidencia" text DEFAULT 'confirmacion' NOT NULL,
	"puntos" text[] DEFAULT '{}'::text[] NOT NULL,
	"critica" boolean DEFAULT false NOT NULL,
	"dias" integer[] NOT NULL,
	"desde" text NOT NULL,
	"hasta" text NOT NULL,
	"activa" boolean DEFAULT true NOT NULL,
	"ultimo_dia" text,
	"creado_por" uuid NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "rutinas_evidencia" CHECK ("rutinas"."evidencia" in ('confirmacion','foto'))
);
--> statement-breakpoint
ALTER TABLE "empresas" ADD COLUMN "piloto_por" uuid;--> statement-breakpoint
ALTER TABLE "operaciones" ADD COLUMN "origen" text;--> statement-breakpoint
ALTER TABLE "fuentes" ADD CONSTRAINT "fuentes_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rutinas" ADD CONSTRAINT "rutinas_empresa_id_area_id_areas_empresa_id_id_fk" FOREIGN KEY ("empresa_id","area_id") REFERENCES "public"."areas"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rutinas" ADD CONSTRAINT "rutinas_empresa_id_usuario_id_usuarios_empresa_id_id_fk" FOREIGN KEY ("empresa_id","usuario_id") REFERENCES "public"."usuarios"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rutinas" ADD CONSTRAINT "rutinas_empresa_id_creado_por_usuarios_empresa_id_id_fk" FOREIGN KEY ("empresa_id","creado_por") REFERENCES "public"."usuarios"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "operaciones_por_origen" ON "operaciones" USING btree ("empresa_id","origen");