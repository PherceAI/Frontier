'use server';

import {headers} from 'next/headers';
import {revalidatePath} from 'next/cache';
import {redirect} from 'next/navigation';
import {after} from 'next/server';
import {z} from 'zod';
import {falloDeIp, ipFrenada} from '@/lib/auth/clave.ts';
import {cerrarSesion, iniciarSesion, INICIO_DE, requerir} from '@/lib/auth/cookies.ts';
import {conectada, modoCentral, nombreCentral, pedirAccion} from '@/lib/central.ts';
import {getDb} from '@/lib/db/index.ts';
import {ctxDeCliente} from '@/lib/auth/enlace-cliente.ts';
import {totalDe, type Borrador} from '@/lib/cotizar.ts';
import {MEDIOS, type Perfil} from '@/lib/db/schema.ts';
import {aCentavos, dinero} from '@/lib/dinero.ts';
import {aUtc, fechaLocal, horario, sumarDias} from '@/lib/fechas.ts';
import {borrarFoto, guardarFoto} from '@/lib/fotos.ts';
import {oir, vuelta} from '@/lib/vigilante.ts';
import {conversar, type Contesta} from '@/nucleo/conversar.ts';
import {encargar, guardarRutina, pausarRutina, retirar, yaPedido} from '@/nucleo/encargos.ts';
import {entenderPedido} from '@/nucleo/entender.ts';
import {noLlego, pasar, recibir} from '@/nucleo/pasar.ts';
import {catalogo} from '@/nucleo/consultas.ts';
import {mandar} from '@/nucleo/mandar.ts';
import {cambiarPiloto} from '@/nucleo/piloto.ts';
import {crucesDe, oidoDe} from '@/rubros/index.ts';
import {desuscribir, leerAvisos, suscribir} from '@/nucleo/avisos.ts';
import {guardarEnCarta, quitarDeCarta} from '@/nucleo/carta.ts';
import {aceptar, cambiarResponsable} from '@/nucleo/cotizacion.ts';
import {loQueHayEntre} from '@/nucleo/cuaderno.ts';
import {anularPago, pedirExcepcion, registrarPago, resolverExcepcion} from '@/nucleo/confirmacion.ts';
import {empresaDe, ErrorNucleo, type Ctx} from '@/nucleo/ctx.ts';
import {cambiarActivo, cambiarAreas, crearEmpleado, crearEnlace, entrarConClave, entrarConPin, marcarTurno, nuevoPin, usarEnlace, type Usuario} from '@/nucleo/personal.ts';
import {guardarRecurso, quitarRecurso} from '@/nucleo/recursos.ts';
import {clasesDe} from '@/nucleo/reglas.ts';
import {cancelar, ocupacion, reservar, type NuevaOperacion} from '@/nucleo/reservas.ts';
import {aprobar, asignar, atender, cerrar, destrabar, devolver, reportar, responder, tomar} from '@/nucleo/tareas.ts';
import {prever, publicarVersion, type Efecto} from '@/nucleo/versiones.ts';
import {recordar} from '@/nucleo/vigilante.ts';

export type Respuesta<T = undefined> = {ok: true; mensaje?: string; datos?: T} | {ok: false; mensaje: string};

const Id = z.uuid();
const Texto = z.string().max(500);
const JEFES: Perfil[] = ['gerencia', 'dueno'];

/** Corre una acción con la sesión actual. Los errores del núcleo se muestran; los demás se anotan y se explican sin detalles. */
async function con<T>(perfiles: Perfil[], fn: (ctx: Ctx) => Promise<{mensaje?: string; datos?: T}>): Promise<Respuesta<T>> {
  const ctx = await requerir(...perfiles);
  try {
    const r = await fn(ctx);
    // La Torre mira de nuevo enseguida: si esto afecta a alguien, se entera ya y no en el próximo minuto.
    after(vuelta);
    revalidatePath('/', 'layout');
    return {ok: true, ...r};
  } catch (e) {
    return fallo(e);
  }
}

function fallo(e: unknown): {ok: false; mensaje: string} {
  if (e instanceof ErrorNucleo) return {ok: false, mensaje: e.message};
  if (e instanceof z.ZodError) return {ok: false, mensaje: 'Revisa los datos: hay un campo que no se entiende.'};
  console.error('[accion]', e);
  return {ok: false, mensaje: 'No se pudo guardar. Intenta otra vez.'};
}

// ---------- entrada ----------

async function entrar(fn: () => Promise<Usuario>): Promise<Respuesta> {
  const h = await headers();
  const ip = h.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
  if (ipFrenada(ip)) return {ok: false, mensaje: 'Demasiados intentos. Espera 15 minutos.'};
  let u: Usuario;
  try {
    u = await fn();
  } catch (e) {
    if (e instanceof ErrorNucleo) falloDeIp(ip);
    return fallo(e);
  }
  await iniciarSesion(u);
  redirect(INICIO_DE[u.perfil]);
}

export async function accionPin(codigo: string, usuario: string, pin: string): Promise<Respuesta> {
  return entrar(async () => { porLaPuerta(); return entrarConPin(await getDb(), {codigo: Texto.parse(codigo), usuario: Texto.parse(usuario), pin: Texto.parse(pin)}, new Date()); });
}

export async function accionClave(correo: string, clave: string): Promise<Respuesta> {
  return entrar(async () => entrarConClave(await getDb(), Texto.parse(correo), Texto.parse(clave), new Date()));
}

export async function accionEnlace(token: string): Promise<Respuesta> {
  return entrar(async () => { porLaPuerta(); return usarEnlace(await getDb(), Texto.parse(token), new Date()); });
}

/** Con el modo «solo», el equipo entra únicamente desde la app central. */
function porLaPuerta() {
  if (modoCentral === 'solo') throw new ErrorNucleo(`Ahora se entra desde ${nombreCentral}.`);
}

/** Al salir, este teléfono deja de recibir los avisos de esa persona. */
export async function accionSalir(endpoint: string | null) {
  const ctx = await requerir('empleado', 'gerencia', 'dueno');
  if (endpoint) await desuscribir(ctx, Texto.max(2000).parse(endpoint));
  await cerrarSesion();
  redirect('/entrar');
}

// ---------- operaciones ----------

const FormularioOperacion = z.object({
  clase: Texto, titulo: Texto, cliente: Texto, contacto: Texto, fecha: Texto, fechaFin: Texto, desde: Texto, hasta: Texto, adultos: z.number().int().min(0), ninos: z.number().int().min(0),
  recursoIds: z.array(Id).max(20), montaje: Texto, detalles: z.record(Texto, Texto), notas: z.string().max(2000), ajusteCentavos: z.number().int().nullable(),
  items: z.array(z.object({
    descripcion: Texto, cantidad: z.number().int().positive(), categoria: Texto.nullable(), precioCentavos: z.number().int().min(0).optional(), porPersona: z.boolean().optional(),
    incluye: z.array(Texto).max(30).optional(), hora: z.string().regex(/^\d\d:\d\d$/).optional(),
    veces: z.object({n: z.number().int().min(1).max(365), de: z.string().max(20)}).optional(),
  })).max(50),
});

/** Una estadía dice su día de salida. Lo demás, si termina antes de la hora en que empieza, termina al día siguiente (una boda de 19:00 a 02:00). */
function tramo(f: {fecha: string; desde: string; hasta: string; fechaFin?: string}, zona: string) {
  const inicio = aUtc(f.fecha, f.desde, zona);
  const fin = inicio && aUtc(f.fechaFin || (f.hasta <= f.desde ? sumarDias(f.fecha, 1) : f.fecha), f.hasta, zona);
  return inicio && fin ? {inicio, fin} : null;
}

export async function accionOcupados(fecha: string, desde: string, hasta: string, excepto?: string): Promise<{recursoId: string; titulo: string}[]> {
  const ctx = await requerir(...JEFES);
  const e = await empresaDe(ctx);
  const t = tramo({fecha: String(fecha), desde: String(desde), hasta: String(hasta)}, e.zonaHoraria);
  if (!t) return [];
  const antes = new Date(t.inicio.getTime() - e.politicas.preparacionMin * 60_000);
  const despues = new Date(t.fin.getTime() + e.politicas.retiroMin * 60_000);
  return (await ocupacion(ctx, antes, despues, excepto && Id.parse(excepto))).map((o) => ({recursoId: o.recursoId, titulo: o.titulo}));
}

async function leerFormulario(ctx: Ctx, entrada: Borrador): Promise<NuevaOperacion> {
  const f = FormularioOperacion.parse(entrada);
  const e = await empresaDe(ctx);
  const estadia = clasesDe(e.vocabulario).find((c) => c.clave === f.clase)?.estadia;
  const t = tramo(estadia ? f : {...f, fechaFin: ''}, e.zonaHoraria);
  if (!t) throw new ErrorNucleo('Revisa la fecha y las horas.');
  const items = f.items.filter((i) => i.descripcion.trim());
  const detalles = Object.entries(f.detalles).map(([nombre, valor]) => ({nombre, valor: valor.trim()})).filter((d) => d.valor);
  return {
    ...t, clase: f.clase, titulo: f.titulo.trim(), cliente: f.cliente.trim(), contacto: f.contacto.trim() || null, cantidad: f.adultos + f.ninos, ...(f.ninos && {ninos: f.ninos}),
    // El total lo suma el servidor: nadie lo manda escrito.
    totalCentavos: totalDe(items, f.ajusteCentavos ?? 0), ...(f.ajusteCentavos !== null && {ajusteCentavos: f.ajusteCentavos}),
    recursoIds: f.recursoIds, montaje: f.montaje.trim() || null, ...(detalles.length && {detalles}), notas: f.notas.trim() || null, items,
  };
}

/** Lo que ya hay ese mes, para elegir el día viendo el cuaderno. */
export async function accionMes(mes: string): Promise<{fecha: string; hasta: string; titulo: string; horas: string; lugar: string; confirmado: boolean}[]> {
  const ctx = await requerir(...JEFES);
  const {zonaHoraria: z} = await empresaDe(ctx);
  const desde = aUtc(`${String(mes)}-01`, '00:00', z);
  if (!desde) return [];
  const hasta = aUtc(`${sumarDias(`${mes}-01`, 32).slice(0, 7)}-01`, '00:00', z)!;
  return (await loQueHayEntre(ctx, desde, hasta)).map((r) => ({
    fecha: fechaLocal(r.inicio, z), hasta: fechaLocal(new Date(r.fin.getTime() - 1), z), titulo: r.titulo, horas: horario(r.inicio, r.fin, z), lugar: r.recursos.join(' y '), confirmado: r.estado !== 'tentativa',
  }));
}

export async function accionReservar(entrada: Borrador): Promise<Respuesta<{id: string}>> {
  return con(JEFES, async (ctx) => ({datos: {id: (await reservar(ctx, await leerFormulario(ctx, entrada))).id}}));
}

/** Muestra a quién afecta un cambio antes de publicarlo. No guarda nada. */
export async function accionPrever(id: string, entrada: Borrador): Promise<Respuesta<{cambios: string[]; areas: Efecto[]}>> {
  const ctx = await requerir(...JEFES);
  try {
    return {ok: true, datos: await prever(ctx, Id.parse(id), await leerFormulario(ctx, entrada))};
  } catch (e) {
    return fallo(e);
  }
}

export async function accionPublicar(id: string, entrada: Borrador, motivo: string): Promise<Respuesta<{version: number}>> {
  return con(JEFES, async (ctx) => ({datos: {version: (await publicarVersion(ctx, Id.parse(id), await leerFormulario(ctx, entrada), Texto.parse(motivo).trim() || null)).version}}));
}

/** El comprobante se guarda primero: si el pago no entra, la foto se borra. */
export async function accionPago(f: FormData): Promise<Respuesta> {
  return con(JEFES, async (ctx) => {
    const id = Id.parse(f.get('id'));
    const centavos = aCentavos(Texto.parse(f.get('monto')));
    if (!centavos) throw new ErrorNucleo('Escribe cuánto pagó. Ejemplo: 600 o 600,50');
    const medio = z.enum(MEDIOS).safeParse(f.get('medio'));
    if (!medio.success) throw new ErrorNucleo('Toca cómo pagó.');
    const foto = f.get('foto');
    const guardada = foto instanceof File && foto.size ? await guardarFoto(ctx.empresaId, foto) : undefined;
    const tirar = () => guardada && borrarFoto(ctx.empresaId, guardada.archivo);
    try {
      const r = await registrarPago(ctx, id, centavos, null, {id: Id.parse(f.get('pago')), medio: medio.data, comprobante: guardada});
      if (r.repetido) await tirar();
      return {mensaje: r.estado === 'tentativa' ? `Pago guardado. Faltan ${dinero(r.faltaCentavos)} para confirmar.` : 'Pago guardado.'};
    } catch (e) {
      await tirar();
      throw e;
    }
  });
}

export async function accionAnularPago(pagoId: string): Promise<Respuesta> {
  return con(JEFES, async (ctx) => { await anularPago(ctx, Id.parse(pagoId)); return {mensaje: 'Pago anulado. Ya no suma.'}; });
}

export async function accionResponsable(id: string, usuarioId: string): Promise<Respuesta> {
  return con(JEFES, async (ctx) => ({mensaje: `Ahora responde ${await cambiarResponsable(ctx, Id.parse(id), Id.parse(usuarioId))}.`}));
}

const EnCarta = z.object({id: Id.optional(), nombre: z.string().max(120), categoria: Texto.nullable(), precioCentavos: z.number(), porPersona: z.boolean(), incluye: z.array(Texto).max(30)});
export async function accionGuardarEnCarta(entrada: z.infer<typeof EnCarta>): Promise<Respuesta<{id: string}>> {
  return con(JEFES, async (ctx) => ({mensaje: 'Guardado.', datos: {id: await guardarEnCarta(ctx, EnCarta.parse(entrada))}}));
}

export async function accionQuitarDeCarta(id: string): Promise<Respuesta> {
  return con(JEFES, async (ctx) => { await quitarDeCarta(ctx, Id.parse(id)); return {mensaje: 'Quitado de la lista.'}; });
}

/** Lo toca el cliente desde su enlace, sin cuenta. El enlace es la llave: solo abre esa cotización. */
export async function accionAceptar(token: string, version: number): Promise<Respuesta> {
  try {
    const ctx = await ctxDeCliente(Texto.parse(token));
    if (!ctx) throw new ErrorNucleo('Este enlace no es válido. Pide uno nuevo.');
    await aceptar(ctx.ctx, ctx.id, z.number().int().positive().parse(version));
    after(vuelta);
    revalidatePath('/', 'layout');
    return {ok: true};
  } catch (e) {
    return fallo(e);
  }
}

export async function accionPedirExcepcion(id: string, motivo: string): Promise<Respuesta> {
  return con(JEFES, async (ctx) => {
    await pedirExcepcion(ctx, Id.parse(id), Texto.parse(motivo));
    return {mensaje: 'Solicitud enviada.'};
  });
}

export async function accionResolverExcepcion(id: string, aprobar: boolean): Promise<Respuesta> {
  return con(JEFES, async (ctx) => {
    await resolverExcepcion(ctx, Id.parse(id), aprobar === true, null);
    return {mensaje: aprobar ? 'Aprobada. Las tareas ya están en marcha.' : 'Rechazada.'};
  });
}

export async function accionCancelar(id: string, motivo: string): Promise<Respuesta> {
  return con(JEFES, async (ctx) => {
    await cancelar(ctx, Id.parse(id), Texto.parse(motivo));
    return {mensaje: 'Cancelado.'};
  });
}

// ---------- tareas ----------

const TODOS: Perfil[] = ['empleado', 'gerencia', 'dueno'];

const Ids = z.array(Id).min(1).max(50);

/** «Yo voy», ahora o en un rato. */
export async function accionTomar(ids: string[], enMin: number | null = null): Promise<Respuesta> {
  return con(TODOS, async (ctx) => {
    await tomar(ctx, Ids.parse(ids), z.number().int().nullable().parse(enMin));
    return {};
  });
}

/** «No puedo»: que vaya esta persona, o que Torre busque a otra. */
export async function accionPasar(id: string, a: string | null = null): Promise<Respuesta<{pregunta: string | null; sigue: boolean}>> {
  return con(['empleado'], async (ctx) => ({datos: await pasar(ctx, Id.parse(id), Id.nullable().parse(a))}));
}

/** Quien lo pidió dice que llegó, o que ya se enteró de que no se puede. */
export async function accionRecibir(operacionId: string): Promise<Respuesta> {
  return con(['empleado'], async (ctx) => { await recibir(ctx, Id.parse(operacionId)); return {}; });
}

export async function accionNoLlego(operacionId: string): Promise<Respuesta> {
  return con(['empleado'], async (ctx) => { await noLlego(ctx, Id.parse(operacionId)); return {}; });
}

export async function accionResponder(id: string): Promise<Respuesta> {
  return con(TODOS, async (ctx) => {
    await responder(ctx, Id.parse(id));
    return {};
  });
}

export async function accionAsignar(ids: string[], usuarioId: string): Promise<Respuesta> {
  return con(JEFES, async (ctx) => ({mensaje: `Listo, le avisamos a ${await asignar(ctx, Ids.parse(ids), Id.parse(usuarioId))}. Te diremos si no confirma.`}));
}

export async function accionAtender(id: string): Promise<Respuesta> {
  return con(JEFES, async (ctx) => {
    await atender(ctx, Id.parse(id));
    return {mensaje: 'Ya sabe que lo estás viendo.'};
  });
}

export async function accionAprobar(id: string): Promise<Respuesta> {
  return con(JEFES, async (ctx) => {
    await aprobar(ctx, Id.parse(id));
    return {mensaje: 'Foto aprobada.'};
  });
}

export async function accionDevolver(id: string, motivo: string): Promise<Respuesta> {
  return con(JEFES, async (ctx) => {
    await devolver(ctx, Id.parse(id), Texto.parse(motivo));
    return {mensaje: 'Enviado. Te avisamos cuando lo corrija.'};
  });
}

export async function accionCerrar(form: FormData): Promise<Respuesta<{faltante: number}>> {
  return con(TODOS, async (ctx) => {
    const id = Id.parse(form.get('id'));
    const n = form.get('cantidad');
    const archivo = form.get('foto');
    const foto = archivo instanceof File && archivo.size ? await guardarFoto(ctx.empresaId, archivo) : undefined;
    try {
      const puntos = form.getAll('punto').map((p) => Texto.parse(p));
      const r = await cerrar(ctx, id, {cantidad: typeof n === 'string' && n.trim() ? Number(n) : undefined, puntos, foto});
      return {mensaje: r.faltante ? `Gerencia ya sabe que faltan ${r.faltante}. Gracias por avisar a tiempo.` : '¡Listo! Quedó registrado.', datos: {faltante: r.faltante}};
    } catch (e) {
      if (foto) await borrarFoto(ctx.empresaId, foto.archivo);
      throw e;
    }
  });
}

export async function accionReportar(id: string, motivo: string): Promise<Respuesta> {
  return con(TODOS, async (ctx) => {
    await reportar(ctx, Id.parse(id), Texto.parse(motivo));
    return {};
  });
}

export async function accionDestrabar(id: string, solucion: string): Promise<Respuesta> {
  return con(JEFES, async (ctx) => {
    await destrabar(ctx, Id.parse(id), Texto.parse(solucion));
    return {mensaje: 'Respuesta enviada al área.'};
  });
}

export async function accionTurno(entra: boolean, nota = ''): Promise<Respuesta> {
  return con(['empleado'], async (ctx) => {
    await marcarTurno(ctx, entra === true, Texto.parse(nota));
    return {};
  });
}

// ---------- la Torre: hablarle y pedirle ----------

/** Contesta o devuelve un borrador. No cambia nada. */
export async function accionPreguntar(texto: string): Promise<Respuesta<Contesta>> {
  const ctx = await requerir(...JEFES);
  try {
    const {rubro} = await empresaDe(ctx);
    return {ok: true, datos: await conversar(ctx, Texto.max(300).parse(texto), {alias: oidoDe(rubro), cruces: crucesDe(rubro)})};
  } catch (e) {
    return fallo(e);
  }
}

/** Le pide a otra aplicación lo que ella sabe hacer con algo pendiente. Si no salió, se dice y no se celebra. */
export async function accionMandar(origen: string, accion: string): Promise<Respuesta> {
  let hecho = false;
  const r: Respuesta = await con(JEFES, async (ctx) => {
    const dicho = await mandar(ctx, {origen: Texto.parse(origen), accion: Texto.parse(accion)}, pedirAccion);
    hecho = dicho.hecho;
    // Se la vuelve a oír enseguida, para que lo resuelto desaparezca de la pantalla. Si tarda, llegará en la próxima vuelta.
    await Promise.race([oir(), new Promise((listo) => setTimeout(listo, 3000))]);
    return {mensaje: dicho.dice};
  });
  return r.ok && !hecho ? {ok: false, mensaje: r.mensaje!} : r;
}

const FormularioEncargo = z.object({
  titulo: Texto, detalle: Texto, areaId: Id, usuarioId: Id.nullable(), fecha: Texto, hora: Texto, evidencia: z.enum(['confirmacion', 'numero', 'foto']),
  cantidad: z.number().nullable(), unidad: Texto, puntos: z.array(Texto).max(30), critica: z.boolean(), origen: Texto.nullable(),
});
export type FormularioEncargo = z.infer<typeof FormularioEncargo>;

export async function accionEncargar(entrada: FormularioEncargo): Promise<Respuesta<{id: string}>> {
  return con(JEFES, async (ctx) => {
    const {fecha, hora, ...f} = FormularioEncargo.parse(entrada);
    const venceEn = aUtc(fecha, hora, (await empresaDe(ctx)).zonaHoraria);
    if (!venceEn) throw new ErrorNucleo('Revisa el día y la hora.');
    const r = await encargar(ctx, {...f, venceEn, unidad: f.unidad || null});
    return {mensaje: r.a ? `Enviado a ${r.a}. Te diré si no confirma.` : 'Enviado. Busco quién lo haga y te digo cuando esté.', datos: {id: r.id}};
  });
}

/** Qué pidió, a qué área y para cuándo. Lo que no se entiende queda en nulo y se pregunta. No guarda nada. */
export async function accionEntender(texto: string): Promise<Respuesta<{titulo: string; areaId: string | null; venceEn: Date | null}>> {
  const ctx = await requerir('empleado');
  try {
    const [{rubro, zonaHoraria}, {areas}, antes] = await Promise.all([empresaDe(ctx), catalogo(ctx), yaPedido(ctx)]);
    return {ok: true, datos: entenderPedido(Texto.max(200).parse(texto), {areas, alias: oidoDe(rubro), ahora: ctx.ahora, zona: zonaHoraria}, antes)};
  } catch (e) {
    return fallo(e);
  }
}

/** Alguien del equipo le pide algo a otra área. Torre escoge a quién preguntarle. */
export async function accionPedir(titulo: string, areaId: string, para: {enMin: number} | {venceEn: Date}): Promise<Respuesta<{a: string | null}>> {
  return con(['empleado'], async (ctx) => {
    const p = z.union([z.object({enMin: z.number().int().min(5).max(24 * 60)}), z.object({venceEn: z.date()})]).parse(para);
    const {a} = await encargar(ctx, {titulo: Texto.parse(titulo), areaId: Id.parse(areaId), venceEn: 'enMin' in p ? new Date(ctx.ahora.getTime() + p.enMin * 60_000) : p.venceEn});
    return {datos: {a}};
  });
}

export async function accionRetirar(id: string): Promise<Respuesta> {
  return con(TODOS, async (ctx) => { await retirar(ctx, Id.parse(id)); return {mensaje: 'Listo, ya no hace falta.'}; });
}

const FormularioRutina = z.object({
  id: Id.nullable(), titulo: Texto, detalle: Texto, areaId: Id, usuarioId: Id.nullable(), evidencia: z.enum(['confirmacion', 'foto']), puntos: z.array(Texto).max(30),
  critica: z.boolean(), dias: z.array(z.number().int().min(0).max(6)).max(7), desde: Texto, hasta: Texto,
});
export type FormularioRutina = z.infer<typeof FormularioRutina>;

export async function accionGuardarRutina(entrada: FormularioRutina): Promise<Respuesta> {
  return con(JEFES, async (ctx) => {
    const {id, ...f} = FormularioRutina.parse(entrada);
    await guardarRutina(ctx, {...f, id: id ?? undefined});
    return {mensaje: 'Rutina guardada. Torre la pide sola cada día que toca.'};
  });
}

export async function accionPausarRutina(id: string, activa: boolean): Promise<Respuesta> {
  return con(JEFES, async (ctx) => { await pausarRutina(ctx, Id.parse(id), activa === true); return {}; });
}

export async function accionPiloto(encendido: boolean): Promise<Respuesta> {
  return con(JEFES, async (ctx) => { await cambiarPiloto(ctx, encendido === true); return {}; });
}

// ---------- avisos ----------

export async function accionRecordar(operacionId: string, a: 'area' | 'gerencia', area?: string): Promise<Respuesta> {
  return con(JEFES, async (ctx) => ({mensaje: `Listo, le avisamos a ${new Intl.ListFormat('es').format(await recordar(ctx, Id.parse(operacionId), a === 'gerencia' ? a : 'area', area && Texto.parse(area)))}.`}));
}

export async function accionLeerAvisos() {
  await leerAvisos(await requerir(...TODOS));
  revalidatePath('/', 'layout');
}

const Suscripcion = z.object({endpoint: z.url().max(2000), keys: z.object({p256dh: z.string().max(200), auth: z.string().max(100)})});

export async function accionSuscribir(entrada: unknown): Promise<Respuesta> {
  const ctx = await requerir(...TODOS);
  try {
    const s = Suscripcion.parse(entrada);
    await suscribir(ctx, s.endpoint, s.keys);
    return {ok: true};
  } catch (e) {
    return fallo(e);
  }
}

// ---------- espacios ----------

export async function accionGuardarRecurso(id: string | null, nombre: string, capacidad: number | null): Promise<Respuesta> {
  return con(JEFES, async (ctx) => {
    await guardarRecurso(ctx, {id: id ? Id.parse(id) : undefined, nombre: Texto.parse(nombre), capacidad: z.number().nullable().parse(capacidad)});
    return {mensaje: 'Guardado.'};
  });
}

export async function accionQuitarRecurso(id: string): Promise<Respuesta> {
  return con(JEFES, async (ctx) => {
    await quitarRecurso(ctx, Id.parse(id));
    return {mensaje: 'Quitado.'};
  });
}

// ---------- equipo ----------

/** Conectada a la app central, quién entra se decide allá. Aquí solo se organiza. */
function aquiSeManeja() {
  if (conectada) throw new ErrorNucleo(`Quién entra a Torre se decide en ${nombreCentral}.`);
}

export async function accionAreas(id: string, areaIds: string[]): Promise<Respuesta> {
  return con(JEFES, async (ctx) => {
    await cambiarAreas(ctx, Id.parse(id), z.array(Id).max(50).parse(areaIds));
    return {};
  });
}

export async function accionCrearEmpleado(nombre: string, usuario: string, areaIds: string[]): Promise<Respuesta<{id: string; nombre: string; pin: string}>> {
  return con(JEFES, async (ctx) => {
    aquiSeManeja();
    const r = await crearEmpleado(ctx, {nombre: Texto.parse(nombre), usuario: Texto.parse(usuario), areaIds: z.array(Id).parse(areaIds)});
    return {datos: {...r, nombre: nombre.trim()}};
  });
}

export async function accionNuevoPin(id: string): Promise<Respuesta<{pin: string}>> {
  return con(JEFES, async (ctx) => { aquiSeManeja(); return {datos: {pin: await nuevoPin(ctx, Id.parse(id))}}; });
}

export async function accionCrearEnlace(id: string): Promise<Respuesta<{ruta: string}>> {
  return con(JEFES, async (ctx) => { aquiSeManeja(); return {datos: {ruta: `/e/${await crearEnlace(ctx, Id.parse(id))}`}}; });
}

export async function accionActivo(id: string, activo: boolean): Promise<Respuesta> {
  return con(JEFES, async (ctx) => {
    aquiSeManeja();
    await cambiarActivo(ctx, Id.parse(id), activo === true);
    return {};
  });
}
