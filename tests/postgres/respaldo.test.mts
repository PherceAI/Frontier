// Un respaldo que nunca se restauró no es un respaldo. Copia la base, la levanta en otra vacía y comprueba que sigue protegida.
import {after, test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {sql} from 'drizzle-orm';
import {abrirPostgres} from '../../lib/db/index.ts';
import {sembrarDemo} from '../../lib/db/demo.ts';
import {bitacora, empresas, operaciones, reservas, tareas} from '../../lib/db/schema.ts';
import {verificarBitacora} from '../../nucleo/bitacora.ts';

const url = (base: string) => process.env.TEST_DATABASE_URL!.replace(/\/[^/]*$/, `/${base}`);
const dentro = (...a: string[]) => execFileSync('docker', ['exec', process.env.TEST_CONTENEDOR!, ...a], {encoding: 'utf8'});
const abiertas: {cerrar: () => Promise<unknown>}[] = [];
after(() => Promise.all(abiertas.map((a) => a.cerrar())));
async function abrir(base: string) {
  const x = await abrirPostgres(url(base));
  abiertas.push({cerrar: x.cerrar});
  return x.db;
}
/** El mensaje real de Postgres viene como causa del error de Drizzle. */
const causa = (e: unknown) => String((e as {cause?: unknown}).cause ?? e);

test('el respaldo se restaura completo, con la bitácora sana y los candados puestos', async () => {
  dentro('createdb', '-U', 'postgres', 'origen');
  dentro('createdb', '-U', 'postgres', 'copia');
  const origen = await abrir('origen');
  await sembrarDemo(origen);
  dentro('sh', '-c', 'pg_dump -U postgres -Fc origen > /tmp/torre.dump && pg_restore -U postgres --exit-on-error -d copia /tmp/torre.dump');
  const copia = await abrir('copia');

  for (const t of [empresas, operaciones, reservas, tareas, bitacora]) assert.equal(await copia.$count(t), await origen.$count(t));
  assert.ok(await copia.$count(tareas) > 0);
  const [e] = await copia.select().from(empresas);
  const revision = await verificarBitacora({db: copia, empresaId: e.id, actor: {id: null, nombre: 'Prueba', perfil: 'dueno'}, ahora: new Date()});
  assert.equal(revision.ok, true);
  await assert.rejects(copia.execute(sql`delete from bitacora`), (x) => /bit[aá]cora/i.test(causa(x)));
  await assert.rejects(copia.execute(sql`insert into reservas select (jsonb_populate_record(r, jsonb_build_object('id', gen_random_uuid()))).* from reservas r where r.activa limit 1`), (x) => /exclu/i.test(causa(x)));
});
