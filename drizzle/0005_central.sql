ALTER TABLE "usuarios" ADD COLUMN "central" text;--> statement-breakpoint
ALTER TABLE "usuarios" ADD CONSTRAINT "usuarios_empresaId_central_unique" UNIQUE("empresa_id","central");