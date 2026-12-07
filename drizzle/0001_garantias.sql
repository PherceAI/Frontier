-- Lo que Drizzle no sabe expresar. Ver docs/01-base-de-datos.md.
CREATE EXTENSION IF NOT EXISTS btree_gist;
--> statement-breakpoint
ALTER TABLE "reservas" ADD CONSTRAINT "reservas_sin_cruce"
  EXCLUDE USING gist ("recurso_id" WITH =, tstzrange("desde", "hasta", '[)') WITH &&)
  WHERE ("activa");
--> statement-breakpoint
CREATE FUNCTION bitacora_inmutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'La bitácora es inmutable'; END $$;
--> statement-breakpoint
CREATE TRIGGER bitacora_sin_cambios BEFORE UPDATE OR DELETE ON "bitacora"
  FOR EACH ROW EXECUTE FUNCTION bitacora_inmutable();
--> statement-breakpoint
CREATE TRIGGER bitacora_sin_truncar BEFORE TRUNCATE ON "bitacora"
  FOR EACH STATEMENT EXECUTE FUNCTION bitacora_inmutable();
