// Next.js llama a register() una vez al arrancar el servidor.
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const {getDb} = await import('./lib/db/index.ts');
    const db = await getDb();
    // El hotel demo solo en desarrollo, o en un servidor de pruebas con DEMO=1.
    if (process.env.NODE_ENV !== 'production' || process.env.DEMO === '1') {
      const {sembrarDemo} = await import('./lib/db/demo.ts');
      await sembrarDemo(db);
    }
    const {instalarEmpresa} = await import('./lib/db/empresa.ts');
    await instalarEmpresa(db);
    const {arrancarVigilante} = await import('./lib/vigilante.ts');
    arrancarVigilante();
  }
}
