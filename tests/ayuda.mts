import {randomUUID} from 'node:crypto';
import {abrirPglite, type Db} from '../lib/db/index.ts';
import {areas, avisos, recursos, tareas, usuarioAreas, usuarios, type Perfil} from '../lib/db/schema.ts';
import type {Ctx} from '../nucleo/ctx.ts';
import {instalarRubro} from '../nucleo/instalar.ts';
import {registrarPago} from '../nucleo/confirmacion.ts';
import {reservar, type NuevaOperacion} from '../nucleo/reservas.ts';
import {hotelEventos} from '../rubros/hotel-eventos.ts';
import type {Rubro} from '../rubros/tipos.ts';
import {and, eq} from 'drizzle-orm';

// Lunes 7 de diciembre de 2026, 10:00 en Ecuador.
export const HOY = new Date('2026-12-07T15:00:00Z');
// Viernes 18 de diciembre, 18:00 a 22:00 en Ecuador.
export const INICIO = new Date('2026-12-18T23:00:00Z');
export const FIN = new Date('2026-12-19T03:00:00Z');
export const masHoras = (d: Date, h: number) => new Date(d.getTime() + h * 3_600_000);

let compartida: Promise<Db> | undefined;

/** Una empresa nueva y aislada, con dueño, gerencia y una persona por área. */
export async function montar(rubro: Rubro = hotelEventos, db?: Db) {
  db ??= await (compartida ??= abrirPglite());
  const empresaId = await instalarRubro(db, rubro, {codigo: `e${randomUUID().slice(0, 8)}`, nombre: 'Empresa de prueba'});

  async function persona(nombre: string, perfil: Perfil, ...claves: string[]): Promise<Ctx> {
    const [u] = await db!.insert(usuarios).values({empresaId, nombre, perfil}).returning();
    for (const clave of claves) {
      const [a] = await db!.select().from(areas).where(and(eq(areas.empresaId, empresaId), eq(areas.clave, clave)));
      await db!.insert(usuarioAreas).values({empresaId, usuarioId: u.id, areaId: a.id});
    }
    return {db: db!, empresaId, actor: {id: u.id, nombre, perfil}, ahora: HOY};
  }

  const salones = await db.select().from(recursos).where(eq(recursos.empresaId, empresaId)).orderBy(recursos.orden);
  return {db, empresaId, salones, persona, dueno: await persona('Dora', 'dueno'), gerencia: await persona('Gabriel', 'gerencia')};
}

export const evento = (recursoIds: string[], cambios: Partial<NuevaOperacion> = {}): NuevaOperacion => ({
  titulo: 'Congreso Andino', cliente: 'Municipio', contacto: null, inicio: INICIO, fin: FIN, cantidad: 150,
  totalCentavos: 120_000, recursoIds, montaje: 'Auditorio', notas: null,
  items: [{descripcion: 'Micrófono inalámbrico', cantidad: 2, categoria: 'audio'}, {descripcion: 'Coffee break', cantidad: 150, categoria: 'alimentacion'}],
  ...cambios,
});

export const en = (ctx: Ctx, ahora: Date): Ctx => ({...ctx, ahora});

/** Un evento confirmado para el viernes a las 18:00. Quien pruebe el reparto necesita su propia base: ese mira la cola completa. */
export async function listo(db?: Db) {
  const m = await montar(undefined, db);
  const pepe = await m.persona('Pepe', 'empleado', 'bodega');
  const ana = await m.persona('Ana', 'empleado', 'bodega');
  const {id} = await reservar(m.gerencia, evento([m.salones[0].id]));
  await registrarPago(m.gerencia, id, 60_000, null);
  const a = (c: Ctx, h: number) => en(c, masHoras(INICIO, h));
  const t = async (clave: string) => (await m.db.select().from(tareas).where(and(eq(tareas.operacionId, id), eq(tareas.clave, clave))))[0];
  /** Lo nuevo desde la última vez que se miró. */
  let vistos: string[] = [];
  const nuevos = async () => {
    const todos = await m.db.select({id: avisos.id, nombre: usuarios.nombre, nivel: avisos.nivel, titulo: avisos.titulo}).from(avisos).innerJoin(usuarios, eq(usuarios.id, avisos.usuarioId)).where(eq(avisos.empresaId, m.empresaId));
    const r = todos.filter((x) => !vistos.includes(x.id)).map((x) => `${x.nivel} ${x.nombre}: ${x.titulo}`).sort();
    vistos = todos.map((x) => x.id);
    return r;
  };
  return {...m, pepe, ana, id, a, t, nuevos};
}
