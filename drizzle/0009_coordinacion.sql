ALTER TABLE "bloqueos" ADD COLUMN "sin_quien" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "tareas" ADD COLUMN "sigue_con" uuid;--> statement-breakpoint
ALTER TABLE "tareas" ADD COLUMN "no_pueden" uuid[] DEFAULT '{}'::uuid[] NOT NULL;--> statement-breakpoint
ALTER TABLE "tareas" ADD COLUMN "promete_en" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "tareas" ADD COLUMN "reclamos" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "tareas" ADD COLUMN "recibida_en" timestamp with time zone;