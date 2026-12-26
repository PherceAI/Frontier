CREATE TABLE "numeros_dia" (
	"empresa_id" uuid NOT NULL,
	"fuente" text NOT NULL,
	"dia" text NOT NULL,
	"valores" jsonb NOT NULL,
	CONSTRAINT "numeros_dia_empresa_id_fuente_dia_pk" PRIMARY KEY("empresa_id","fuente","dia")
);
--> statement-breakpoint
ALTER TABLE "fuentes" ADD COLUMN "numeros" jsonb;--> statement-breakpoint
ALTER TABLE "numeros_dia" ADD CONSTRAINT "numeros_dia_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE no action ON UPDATE no action;