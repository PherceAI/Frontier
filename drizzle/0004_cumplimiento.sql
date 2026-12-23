ALTER TABLE "bloqueos" ADD COLUMN "atendido_por" uuid;--> statement-breakpoint
ALTER TABLE "bloqueos" ADD COLUMN "atendido_en" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "tareas" ADD COLUMN "puntos" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "tareas" ADD COLUMN "tomada_en" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "tareas" ADD COLUMN "asignada_por" uuid;--> statement-breakpoint
ALTER TABLE "tareas" ADD COLUMN "pregunta_en" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "tareas" ADD COLUMN "respuesta_en" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "tareas" ADD COLUMN "relevo" text;--> statement-breakpoint
ALTER TABLE "tareas" ADD COLUMN "por_revisar" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "tareas" ADD COLUMN "revisada_por" uuid;--> statement-breakpoint
ALTER TABLE "tareas" ADD COLUMN "revisada_en" timestamp with time zone;--> statement-breakpoint
-- Lo que ya estaba en marcha conserva a quien lo tenía.
UPDATE "tareas" SET "tomada_en" = "activa_en", "respuesta_en" = "activa_en" WHERE "tomada_por" IS NOT NULL;--> statement-breakpoint
UPDATE "tareas" SET "estado" = 'pendiente' WHERE "estado" = 'en_proceso' AND "tomada_por" IS NULL;--> statement-breakpoint
ALTER TABLE "tareas" ADD CONSTRAINT "tareas_con_responsable" CHECK ("tareas"."estado" <> 'en_proceso' or ("tareas"."tomada_por" is not null and "tareas"."tomada_en" is not null));--> statement-breakpoint
ALTER TABLE "tareas" ADD CONSTRAINT "tareas_por_revisar" CHECK (not "tareas"."por_revisar" or "tareas"."estado" = 'verificada');