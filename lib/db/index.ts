import {promises as fs} from 'node:fs';
import path from 'node:path';
import type {PgDatabase, PgQueryResultHKT} from 'drizzle-orm/pg-core';
import * as schema from './schema.ts';

// Postgres en producción (DATABASE_URL). Sin DATABASE_URL: PGlite, un Postgres dentro del proceso,
// guardado en data-local/pg. Las pruebas lo usan en memoria.

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

const MIGRACIONES = path.join(process.cwd(), 'drizzle');
const global = globalThis as unknown as {__torreDb?: Promise<Db>};

/** Carpeta de datos locales: la base de desarrollo y las fotos de evidencia. */
export const carpetaDatos = () => process.env.DATA_DIR || path.join(process.cwd(), 'data-local');

/** La base de la aplicación. Se abre y migra una sola vez por proceso. */
export function getDb(): Promise<Db> {
  global.__torreDb ??= abrir().catch((err) => {
    global.__torreDb = undefined;
    throw err;
  });
  return global.__torreDb;
}

async function abrir(): Promise<Db> {
  if (process.env.DATABASE_URL) return (await abrirPostgres(process.env.DATABASE_URL)).db;
  const dir = path.join(carpetaDatos(), 'pg');
  await fs.mkdir(dir, {recursive: true});
  return abrirPglite(dir);
}

export async function abrirPostgres(url: string) {
  const {Pool} = await import('pg');
  const {drizzle} = await import('drizzle-orm/node-postgres');
  const {migrate} = await import('drizzle-orm/node-postgres/migrator');
  const pool = new Pool({connectionString: url, max: Number(process.env.DB_POOL) || 20});
  // Si Postgres se reinicia, las conexiones libres dan error: se descartan solas y no deben tumbar la app.
  pool.on('error', (err) => console.error('[db] conexión perdida:', err.message));
  const db = drizzle(pool, {schema, casing: 'snake_case'});
  await migrate(db, {migrationsFolder: MIGRACIONES});
  return {db: db as unknown as Db, cerrar: () => pool.end()};
}

/** PGlite en una carpeta, o en memoria si no se da carpeta. Siempre migrado. */
export async function abrirPglite(dir?: string): Promise<Db> {
  const {PGlite} = await import('@electric-sql/pglite');
  const {btree_gist} = await import('@electric-sql/pglite/contrib/btree_gist');
  const {drizzle} = await import('drizzle-orm/pglite');
  const {migrate} = await import('drizzle-orm/pglite/migrator');
  const db = drizzle(new PGlite({dataDir: dir, extensions: {btree_gist}}), {schema, casing: 'snake_case'});
  await migrate(db, {migrationsFolder: MIGRACIONES});
  return db as unknown as Db;
}
