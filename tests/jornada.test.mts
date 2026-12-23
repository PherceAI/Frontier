import {test} from 'node:test';
import assert from 'node:assert/strict';
import {and, eq, inArray, isNull, lte} from 'drizzle-orm';
import {avisos, bloqueos, operaciones, tareas, usuarios} from '../lib/db/schema.ts';
import {horaLocal} from '../lib/fechas.ts';
import type {Ctx} from '../nucleo/ctx.ts';
import {enSilencio} from '../nucleo/cumplimiento.ts';
import {marcarTurno} from '../nucleo/personal.ts';
import {aprobar, asignar, atender, cerrar, destrabar, devolver, responder, tomar} from '../nucleo/tareas.ts';
import {revisar} from '../nucleo/vigilante.ts';
import {INICIO, listo, masHoras} from './ayuda.mts';

// Un evento completo, desde que se activan las tareas hasta que empieza, con gente que falla como falla la gente.
// Para leer la conversación: VER=1 npx tsx --test tests/jornada.test.mts

const ZONA = 'America/Guayaquil';
const FOTO = {archivo: 'a.jpg', tipo: 'image/jpeg', bytes: 10};
type Tarea = typeof tareas.$inferSelect;

/** Pasa el tiempo. En cada paso la gente entra o sale, la Torre da su vuelta y cada quien reacciona a lo que le llega. */
async function vivir(m: Awaited<ReturnType<typeof listo>>, horario: Record<string, [string, string]>, gente: Ctx[], reaccion: (yo: Ctx, h: number, t: Tarea[], textos: string[]) => Promise<void>) {
  const dentro = new Set<string>();
  const todos = [...gente, m.gerencia];
  for (let h = -72; h <= 0; h = Math.round((h + (h < -24 ? 1 / 2 : 1 / 6)) * 1200) / 1200) {
    const ahora = masHoras(INICIO, h);
    const hora = horaLocal(ahora, ZONA);
    for (const c of gente) {
      const [entra, sale] = horario[c.actor.nombre] ?? ['', ''];
      const debe = hora >= entra && hora < sale;
      if (dentro.has(c.actor.id!) !== debe) await marcarTurno({...c, ahora}, debe);
      if (debe) dentro.add(c.actor.id!); else dentro.delete(c.actor.id!);
    }
    await revisar({...m.gerencia, ahora});
    const [suyas, llegan] = await Promise.all([
      m.db.select().from(tareas).where(eq(tareas.operacionId, m.id)),
      m.db.select().from(avisos).where(and(eq(avisos.empresaId, m.empresaId), lte(avisos.enviarDesde, ahora), isNull(avisos.leidoEn))),
    ]);
    if (llegan.length) await m.db.update(avisos).set({leidoEn: ahora}).where(inArray(avisos.id, llegan.map((x) => x.id)));
    for (const c of todos) {
      if (c !== m.gerencia && !dentro.has(c.actor.id!)) continue;
      await reaccion({...c, ahora}, h, suyas, llegan.filter((x) => x.usuarioId === c.actor.id).map((x) => x.titulo));
    }
  }
  const dichos = await m.db.select({a: usuarios.nombre, perfil: usuarios.perfil, en: avisos.enviarDesde, creado: avisos.creadoEn, nivel: avisos.nivel, titulo: avisos.titulo, texto: avisos.texto, ids: avisos.tareaIds}).from(avisos).innerJoin(usuarios, eq(usuarios.id, avisos.usuarioId))
    .where(eq(avisos.empresaId, m.empresaId)).orderBy(avisos.enviarDesde);
  if (process.env.VER) for (const d of dichos) console.log(`${((d.en.getTime() - INICIO.getTime()) / 3_600_000).toFixed(1).padStart(6)} h  ${horaLocal(d.en, ZONA)}  ${d.a.padEnd(8)} ${d.titulo}  |  ${d.texto}`);
  return dichos;
}

const porDia = (dichos: {a: string; en: Date}[]) => {
  const n = new Map<string, number>();
  for (const d of dichos) { const k = `${d.a} ${new Date(d.en.getTime() - 5 * 3_600_000).toISOString().slice(0, 10)}`; n.set(k, (n.get(k) ?? 0) + 1); }
  return n;
};

test('con olvidos, faltantes, una foto mala y un área sin nadie, el evento llega completo', async () => {
  const m = await listo();
  const otros = await Promise.all([['Luis', 'audio'], ['Rosa', 'cocina'], ['Iván', 'restaurante'], ['Mario', 'montaje'], ['Julio', 'limpieza'], ['Carla', 'recepcion']].map(([n, a]) => m.persona(n, 'empleado', a)));
  const horario: Record<string, [string, string]> = {Pepe: ['08:00', '17:00'], Ana: ['13:00', '21:00'], Luis: ['08:00', '19:00'], Rosa: ['07:00', '19:00'], Mario: ['09:00', '19:00'], Julio: ['08:00', '19:00'], Carla: ['07:00', '19:00']};
  let devueltas = 0;
  const dichos = await vivir(m, horario, [m.pepe, m.ana, ...otros], async (yo, h, suyas, textos) => {
    const nombre = yo.actor.nombre;
    if (nombre === 'Gabriel') {
      for (const t of suyas) {
        // Mira las fotos cuando le llegan. La primera la devuelve.
        if (t.porRevisar) await (devueltas++ ? aprobar(yo, t.id) : devolver(yo, t.id, 'Falta la última fila'));
        // Contesta solo cuando le insisten.
        if (t.estado === 'bloqueada' && textos.some((x) => x.includes('sigue esperando'))) {
          const [b] = await m.db.select().from(bloqueos).where(and(eq(bloqueos.tareaId, t.id), isNull(bloqueos.resueltoEn)));
          await atender(yo, t.id);
          await destrabar(yo, t.id, `Llegan ${b.faltante} alquilados`);
        }
        // En Restaurante no hay nadie: se la encarga a Julio, de Limpieza.
        if (t.clave === 'cocina.camareros' && !t.tomadaPor && t.estado !== 'verificada' && textos.some((x) => x.startsWith('Restaurante no tiene'))) await asignar(yo, t.id, otros[4].actor.id!);
      }
      // En Bodega nadie contesta: se lo encarga todo a Ana de una vez.
      const sueltas = suyas.filter((t) => t.clave.startsWith('menaje') && !t.tomadaPor && !['verificada', 'bloqueada'].includes(t.estado));
      if (sueltas.length && textos.some((x) => x.includes('cargo en Bodega'))) await asignar(yo, sueltas.map((t) => t.id), m.ana.actor.id!);
      return;
    }
    if (nombre === 'Pepe') return; // Nunca contesta.
    const areas: Record<string, string[]> = {Luis: ['audio.'], Rosa: ['cocina.insumos', 'cocina.servicio'], Mario: ['salon.montaje'], Julio: ['salon.limpieza'], Carla: ['salon.cliente'], Ana: []};
    for (const vista of suyas) {
      const {id} = vista;
      if (yo.ahora < vista.activaEn || vista.estado === 'verificada') continue;
      // Gerencia u otra persona pudo moverla en este mismo momento.
      const [t] = await m.db.select().from(tareas).where(eq(tareas.id, id));
      if (yo.ahora < t.activaEn || t.estado === 'verificada' || t.estado === 'bloqueada') continue;
      const suya = areas[nombre].some((a) => t.clave.startsWith(a)) || t.tomadaPor === yo.actor.id;
      if (!suya) continue;
      if (!t.tomadaEn) { await tomar(yo, id); continue; }
      // Luis se olvida de las pilas hasta que le preguntan. Los demás terminan en una hora.
      if (t.clave === 'audio.pilas' && !textos.some((x) => x.startsWith('¿Sigues') || x.startsWith('Se pasó'))) { if (textos.some((x) => x.startsWith('¿Cómo vas'))) await responder(yo, id); if (h < -13) continue; }
      if (yo.ahora.getTime() - t.tomadaEn.getTime() < 45 * 60_000) continue;
      const corto = t.clave === 'menaje.vasos' && !t.nota ? 120 : t.cantidadRequerida;
      await cerrar(yo, id, {cantidad: corto ?? undefined, puntos: t.puntos, foto: FOTO});
    }
  });

  const fin = await m.db.select().from(tareas).where(eq(tareas.operacionId, m.id));
  assert.deepEqual(fin.filter((t) => t.estado !== 'verificada' || t.porRevisar).map((t) => t.clave), [], 'todo hecho y revisado antes de empezar');
  assert.equal((await m.db.select().from(operaciones).where(eq(operaciones.id, m.id)))[0].estado, 'en_ejecucion');
  assert.deepEqual(dichos.filter((d) => d.titulo.startsWith('Todo listo')).map((d) => d.a).sort(), ['Dora', 'Gabriel']);
  assert.ok(devueltas >= 2, 'la foto mala se corrigió y se volvió a mirar');
  assert.ok(Math.max(...porDia(dichos).values()) <= 14, `nadie recibe avisos sin parar: ${JSON.stringify([...porDia(dichos)])}`);
});

test('si nadie hace nada, ninguna tarea vence sin que Gerencia lo supiera antes', async () => {
  const m = await listo();
  const otros = await Promise.all([['Luis', 'audio'], ['Rosa', 'cocina'], ['Mario', 'montaje']].map(([n, a]) => m.persona(n, 'empleado', a)));
  const dichos = await vivir(m, {Pepe: ['08:00', '17:00'], Luis: ['08:00', '19:00'], Mario: ['12:00', '20:00']}, [m.pepe, m.ana, ...otros], async () => {});
  for (const t of await m.db.select().from(tareas).where(eq(tareas.operacionId, m.id))) {
    const supo = dichos.filter((d) => d.a === 'Gabriel' && d.ids.includes(t.id) && d.en < t.venceEn);
    assert.ok(supo.length, `«${t.titulo}» venció sin que nadie lo supiera`);
  }
  assert.deepEqual(dichos.filter((d) => /[Qq]uedan|[Vv]ence en/.test(d.titulo + d.texto) && d.en.getTime() - d.creado.getTime() > 60_000).map((d) => d.titulo), [], 'el tiempo que dice es el que queda cuando llega');
  assert.ok(!dichos.some((d) => d.a === 'Dora' && enSilencio(d.en, ZONA)), 'al Dueño no se le despierta por algo de la tarde');
  assert.equal(dichos.filter((d) => d.nivel === 3 && d.titulo.startsWith('«Congreso Andino» empieza en 1 h')).length, 2);
  assert.ok(!dichos.some((d) => d.nivel < 3 && enSilencio(d.en, ZONA) && !['Pepe', 'Luis', 'Mario'].includes(d.a)), 'de noche no se molesta a quien no está');
  assert.ok(Math.max(...porDia(dichos).values()) <= 16, `aunque nadie conteste, no se inunda a nadie: ${JSON.stringify([...porDia(dichos)])}`);
});
