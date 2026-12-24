import {and, eq, gt, inArray, or} from 'drizzle-orm';
import {areas, empresas, operaciones, usuarios} from '../lib/db/schema.ts';
import {registrar} from './bitacora.ts';
import {empresaDe, enTransaccion, exigirPerfil, idActor, type Ctx} from './ctx.ts';
import {enSilencio} from './cumplimiento.ts';
import {crearEncargo} from './encargos.ts';
import {fuentesDe, origenDe} from './fuentes.ts';

// El piloto automático. Lo enciende Gerencia o Dirección y solo hace dos cosas, con reglas y siempre a la vista en la bitácora:
//   1. Si nadie contesta y hay alguien en turno en el área, le encarga la tarea a quien tenga menos trabajo (ver vigilante.ts).
//   2. Lo urgente que cuenten las otras aplicaciones lo convierte en una orden para el área que corresponde.
// Nunca toca dinero, fechas, reservas ni a las personas.

const HORA = 3_600_000;
const PLAZO_H = 2;
/** Lo que ya se encargó por este asunto no se vuelve a encargar hasta que pase este tiempo, aunque siga pendiente. */
const DESCANSO_H = 12;

export async function cambiarPiloto(ctx: Ctx, encendido: boolean): Promise<void> {
  exigirPerfil(ctx, 'gerencia', 'dueno');
  await enTransaccion(ctx, async (tx) => {
    if (Boolean((await empresaDe(tx)).pilotoPor) === encendido) return;
    await tx.db.update(empresas).set({pilotoPor: encendido ? idActor(tx) : null}).where(eq(empresas.id, tx.empresaId));
    await registrar(tx, {accion: encendido ? 'piloto_encendido' : 'piloto_apagado'});
  });
}

export async function quienEncendio(ctx: Ctx): Promise<string | null> {
  const {pilotoPor} = await empresaDe(ctx);
  if (!pilotoPor) return null;
  const [u] = await ctx.db.select({nombre: usuarios.nombre}).from(usuarios).where(eq(usuarios.id, pilotoPor));
  return u?.nombre ?? null;
}

/** Lo urgente de las otras aplicaciones pasa a ser una orden. De noche no: a esa hora solo lo ve quien esté mirando. */
export async function ponerDeFuentes(tx: Ctx): Promise<void> {
  const {pilotoPor, zonaHoraria} = await empresaDe(tx);
  if (!pilotoPor || enSilencio(tx.ahora, zonaHoraria)) return;
  const urgentes = (await fuentesDe(tx)).filter((f) => f.estado === 'viva')
    .flatMap((f) => f.pulso!.pendientes.filter((p) => p.nivel === 'urgente').map((p) => ({app: f, p, origen: origenDe(f.clave, p.clave), area: f.areaClave})));
  if (!urgentes.length) return;
  const [lasAreas, puestas] = await Promise.all([
    tx.db.select().from(areas).where(and(eq(areas.empresaId, tx.empresaId), eq(areas.activa, true))),
    tx.db.select({origen: operaciones.origen}).from(operaciones).where(and(
      eq(operaciones.empresaId, tx.empresaId), inArray(operaciones.origen, urgentes.map((u) => u.origen)), or(eq(operaciones.estado, 'confirmada'), gt(operaciones.creadoEn, new Date(tx.ahora.getTime() - DESCANSO_H * HORA))),
    )),
  ]);
  for (const u of urgentes) {
    const area = lasAreas.find((a) => a.clave === u.area);
    if (!area || puestas.some((x) => x.origen === u.origen)) continue;
    await crearEncargo(tx, {
      titulo: u.p.texto.slice(0, 120), detalle: `Lo cuenta ${u.app.nombre}. Resuélvelo allá y ciérralo aquí.`, areaId: area.id, venceEn: new Date(tx.ahora.getTime() + PLAZO_H * HORA), origen: u.origen,
    }, pilotoPor, 'Torre');
  }
}
