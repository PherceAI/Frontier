// Levanta un Postgres desechable en Docker, corre las pruebas de concurrencia y de respaldo, y lo borra.
import {execFileSync, spawnSync} from 'node:child_process';

const docker = (...a) => execFileSync('docker', a, {encoding: 'utf8'}).trim();
const id = docker('run', '-d', '--rm', '-e', 'POSTGRES_PASSWORD=prueba', '-p', '127.0.0.1::5432', 'postgres:17-alpine');
let codigo = 1;
try {
  const puerto = docker('port', id, '5432/tcp').split(':').pop();
  // Se pregunta por TCP: durante la inicialización Postgres solo responde por socket.
  for (let i = 0; ; i++) {
    if (spawnSync('docker', ['exec', id, 'pg_isready', '-h', '127.0.0.1', '-U', 'postgres']).status === 0) break;
    if (i > 60) throw new Error('Postgres no arrancó');
    await new Promise((r) => setTimeout(r, 500));
  }
  const r = spawnSync(process.execPath, ['--import', 'tsx', '--test', '--test-concurrency=1', 'tests/postgres/concurrencia.test.mts', 'tests/postgres/respaldo.test.mts'], {
    stdio: 'inherit', env: {...process.env, TEST_CONTENEDOR: id, TEST_DATABASE_URL: `postgres://postgres:prueba@127.0.0.1:${puerto}/postgres`},
  });
  codigo = r.status ?? 1;
} finally {
  docker('rm', '-f', id);
}
process.exit(codigo);
