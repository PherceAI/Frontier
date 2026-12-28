CREATE TABLE "carta" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid NOT NULL,
	"nombre" text NOT NULL,
	"categoria" text,
	"precio_centavos" integer NOT NULL,
	"por_persona" boolean DEFAULT false NOT NULL,
	"incluye" text[] DEFAULT '{}'::text[] NOT NULL,
	"orden" integer DEFAULT 0 NOT NULL,
	"activo" boolean DEFAULT true NOT NULL,
	CONSTRAINT "carta_empresaId_nombre_unique" UNIQUE("empresa_id","nombre"),
	CONSTRAINT "carta_precio" CHECK ("carta"."precio_centavos" >= 0)
);
--> statement-breakpoint
ALTER TABLE "operaciones" ADD COLUMN "responsable_id" uuid;--> statement-breakpoint
ALTER TABLE "operaciones" ADD COLUMN "aceptada_version" integer;--> statement-breakpoint
ALTER TABLE "operaciones" ADD COLUMN "aceptada_en" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "pagos" ADD COLUMN "medio" text;--> statement-breakpoint
ALTER TABLE "pagos" ADD COLUMN "comprobante" text;--> statement-breakpoint
ALTER TABLE "pagos" ADD COLUMN "comprobante_tipo" text;--> statement-breakpoint
ALTER TABLE "pagos" ADD COLUMN "anulado_por" uuid;--> statement-breakpoint
ALTER TABLE "pagos" ADD COLUMN "anulado_en" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "carta" ADD CONSTRAINT "carta_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "operaciones" ADD CONSTRAINT "operaciones_empresa_id_responsable_id_usuarios_empresa_id_id_fk" FOREIGN KEY ("empresa_id","responsable_id") REFERENCES "public"."usuarios"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "pagos_de_operacion" ON "pagos" USING btree ("operacion_id");--> statement-breakpoint
ALTER TABLE "pagos" ADD CONSTRAINT "pagos_medio" CHECK ("pagos"."medio" in ('efectivo','transferencia','tarjeta'));