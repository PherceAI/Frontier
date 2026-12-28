// Next.js llama a register() una vez al arrancar el servidor.
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const {getDb} = await import('./lib/db/index.ts');
    const db = await getDb();
    // El hotel demo solo en desarrollo, o en un servidor de pruebas con DEMO=1.
    if (process.env.NODE_ENV !== 'production' || process.env.DEMO === '1') {
      const {oirDemo, PLANO_DEMO, sembrarDemo} = await import('./lib/db/demo.ts');
      process.env.EMPRESA_PLANO ||= PLANO_DEMO;
      await sembrarDemo(db);
      if (!process.env.CENTRAL_URL) setInterval(() => void oirDemo(db).catch(() => {}), 60_000);
    }
    const {instalarEmpresa} = await import('./lib/db/empresa.ts');
    await instalarEmpresa(db);
    const {arrancarVigilante} = await import('./lib/vigilante.ts');
    arrancarVigilante();
  }
}
