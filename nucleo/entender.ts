import {aUtc, diaSemana, fechaLocal, sumarDias} from '../lib/fechas.ts';

// Lo que alguien le dice a la Torre, entendido con reglas. Puro: sin base de datos y sin IA. Si algo no se entiende, se dice.
// Una orden nunca se crea desde aquí: sale un borrador y la persona lo confirma con un toque.

export interface Oido {
  personas: {id: string; nombre: string; areas: string[]}[];
  areas: {id: string; clave: string; nombre: string}[];
  /** Otras formas de nombrar cada área, por clave. */
  alias: Record<string, string[]>;
  fuentes: {clave: string; nombre: string}[];
  ahora: Date;
  zona: string;
}

export interface Borrador {
  titulo: string;
  areaId: string | null;
  usuarioId: string | null;
  venceEn: Date;
  /** La hora la dijo la persona. Si no, es una propuesta. */
  dijoHora: boolean;
  critica: boolean;
  evidencia: 'confirmacion' | 'foto';
}

export type Entendido =
  | {tipo: 'orden'; borrador: Borrador; /** Hay más de alguien con ese nombre. */ dudas: string[]; /** Lo dijo como un recordatorio: «recuérdale», «pídele», «avísale». */ recuerda: boolean}
  | {tipo: 'turno' | 'falta'; areaId: string | null}
  | {tipo: 'persona'; usuarioId: string}
  | {tipo: 'area'; areaId: string}
  | {tipo: 'fuente'; clave: string}
  | {tipo: 'eventos'; dias: number; desde: number}
  /** Los números de cada día, de una aplicación o de todas. `ayer`: solo ese día. */
  | {tipo: 'numeros'; areaId: string | null; ayer: boolean}
  /** Lo que las otras aplicaciones saben de dinero. `debe`: preguntó cuánto debemos nosotros. */
  | {tipo: 'dinero'; areaId: string | null; debe: boolean}
  | {tipo: 'saludo' | 'gracias' | 'puede' | 'cobro' | 'resumen' | 'nada'};

const HORA = 3_600_000;
/** Letra por letra, para que cada posición coincida con el texto original. */
export const llano = (s: string) => [...s].map((c) => c.normalize('NFD')[0].toLowerCase()).join('');
export const palabra = (p: string) => new RegExp(`(?<![a-z0-9])${p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ +/g, ' +')}(?![a-z0-9])`);

/** Un texto del que se van quitando partes ya entendidas. */
class Resto {
  texto: string;
  constructor(t: string) { this.texto = t.normalize('NFC').replace(/\s+/g, ' ').trim(); }
  get llano() { return llano(this.texto); }
  /** Quita lo que coincide y lo devuelve. */
  sacar(re: RegExp): RegExpExecArray | null {
    const m = re.exec(this.llano);
    if (m) this.texto = `${this.texto.slice(0, m.index)} ${this.texto.slice(m.index + m[0].length)}`.replace(/\s+/g, ' ').trim();
    return m;
  }
}

const DIAS = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
const ANTES = '(?:(?:para|antes de|hasta|a mas tardar|como a|a|tipo) )?';

/** «a las 5», «mañana a las 10», «en media hora», «el viernes», «esta tarde». Null si no dijo cuándo. */
export function leerCuando(r: Resto, ahora: Date, zona: string): Date | null {
  const en = r.sacar(/(?<![a-z])(?:en|dentro de) (?:(media) hora|(una) hora|(\d{1,3}) ?(min|minutos?|h|horas?))(?![a-z])/);
  if (en) return new Date(ahora.getTime() + (en[1] ? 0.5 : en[2] ? 1 : /^m/.test(en[4]) ? Number(en[3]) / 60 : Number(en[3])) * HORA);

  const hoy = fechaLocal(ahora, zona);
  const reloj = r.sacar(new RegExp(`(?<![a-z0-9])${ANTES}(?:las|la) (\\d{1,2})(?:[:.h](\\d\\d)| y (media|cuarto))?(?: ?(a\\.? ?m\\.?|p\\.? ?m\\.?|de la manana|de la tarde|de la noche))?(?![a-z0-9])`))
    ?? r.sacar(new RegExp(`(?<![a-z0-9])${ANTES}(\\d{1,2}):(\\d\\d)()(?: ?(a\\.? ?m\\.?|p\\.? ?m\\.?))?(?![a-z0-9])`));
  const mediodia = !reloj && r.sacar(new RegExp(`(?<![a-z])${ANTES}?(?:el |al )?mediodia(?![a-z])`));
  const parte = !reloj && !mediodia ? r.sacar(new RegExp(`(?<![a-z])${ANTES}(?:esta|en la) (tarde|noche)(?![a-z])`)) : null;
  const dicho = r.sacar(new RegExp(`(?<![a-z])(?:(?:para|antes del?|hasta) )?(?:el )?(hoy(?: mismo)?|pasado manana|manana|${DIAS.join('|')})(?![a-z])`));

  let dia: string | null = null;
  if (dicho) {
    const d = dicho[1];
    dia = d.startsWith('hoy') ? hoy : d === 'manana' ? sumarDias(hoy, 1) : d === 'pasado manana' ? sumarDias(hoy, 2) : sumarDias(hoy, (DIAS.indexOf(d) - diaSemana(hoy) + 7) % 7 || 7);
  }
  if (!reloj) {
    if (!mediodia && !parte && !dia) return null;
    const cual = aUtc(dia ?? hoy, mediodia ? '12:00' : parte?.[1] === 'noche' ? '21:00' : '18:00', zona)!;
    return cual > ahora ? cual : dia && dia !== hoy ? cual : new Date(ahora.getTime() + 2 * HORA);
  }
  const min = reloj[2] ?? (reloj[3] === 'media' ? '30' : reloj[3] === 'cuarto' ? '15' : '00');
  const h = Number(reloj[1]);
  if (h > 23 || Number(min) > 59) return null;
  const a = (dd: string, hh: number) => aUtc(dd, `${String(hh % 24).padStart(2, '0')}:${min}`, zona)!;
  const marca = reloj[4]?.replace(/[. ]/g, '');
  if (h > 12 || h === 0 || marca) {
    const pm = marca && (marca === 'pm' || /tarde|noche/.test(marca));
    const hh = pm ? (h % 12) + 12 : marca ? h % 12 : h;
    const t = a(dia ?? hoy, hh);
    return t > ahora || dia ? t : a(sumarDias(hoy, 1), hh);
  }
  // Sin decir si es de la mañana o de la tarde: hoy, la próxima que llegue; otro día, en horas de trabajo.
  if (!dia || dia === hoy) {
    const proxima = [a(hoy, h % 12), a(hoy, (h % 12) + 12)].find((t) => t > ahora);
    return proxima ?? a(sumarDias(hoy, 1), h < 7 ? h + 12 : h);
  }
  return a(dia, h < 7 ? h + 12 : h);
}

/** «que limpie» → «Limpiar». Lo que no está aquí se deja como lo dijo la persona. */
const HACER: Record<string, string> = {
  haga: 'hacer', traiga: 'traer', ponga: 'poner', vaya: 'ir', suba: 'subir', recoja: 'recoger', tienda: 'tender', barra: 'barrer', atienda: 'atender', saque: 'sacar', busque: 'buscar', verifique: 'verificar', pague: 'pagar',
  entregue: 'entregar', cuente: 'contar', cierre: 'cerrar', encienda: 'encender', prenda: 'prender', vea: 'ver', sirva: 'servir', reponga: 'reponer', coloque: 'colocar', seque: 'secar', imprima: 'imprimir', escriba: 'escribir',
  organice: 'organizar', desinfecte: 'desinfectar', abra: 'abrir', mueva: 'mover', riegue: 'regar', cargue: 'cargar', apague: 'apagar', reciba: 'recibir', corrija: 'corregir', pida: 'pedir', este: 'estar',
};
const AR = 'limpi|revis|cambi|llev|baj|prepar|lav|compr|llam|arregl|orden|planch|dobl|trape|repar|instal|confirm|envi|mand|cobr|quit|termin|ayud|dej|mont|desmont|prueb|pint|aspir|recib|registr|entr|guard|acompan|avis'.split('|');
export function enInfinitivo(frase: string): string {
  const m = /^(?:(me|le|les|lo|la|los|las|se) )?(\S+)(.*)$/s.exec(frase);
  if (!m) return frase;
  const v = llano(m[2]).replace(/n$/, '');
  const raiz = v.endsWith('e') ? v.slice(0, -1) : '';
  const inf = HACER[v] ?? (AR.includes(raiz) ? (raiz === 'prueb' ? 'probar' : raiz === 'acompan' ? 'acompañar' : `${raiz}ar`) : null);
  return inf ? inf + m[3] : frase;
}
const conMayuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const MANDA = /^(?:(?:torre|oye|por favor|porfa)[, ]+)*(?:puedes |podrias )?(encarga\w*|encarg[ao]r\w*|dile\w*|decir?le\w*|pid[ea]\w*|pedir\w*|manda\w*|ordena\w*|asigna\w*|recuerda\w*|avisa\w*|necesito que|quiero que|hay que|que)(?![a-z])/;
const INFINITIVO = /^(?!ver |saber )[a-z]{2,}(?:ar|er|ir)(?:le|les|lo|la|los|las)? /;

function buscarPersona(t: string, personas: Oido['personas']) {
  const entero = personas.filter((p) => palabra(llano(p.nombre)).test(t));
  if (entero.length) return entero;
  return personas.filter((p) => palabra(llano(p.nombre.split(' ')[0])).test(t));
}

/** Todas las formas de nombrar un área, la más larga primero: «audio y video» antes que «audio». */
const nombresDeArea = (o: Pick<Oido, 'areas' | 'alias'>) => o.areas.flatMap((a) => [llano(a.nombre), ...(o.alias[a.clave] ?? [])].map((n) => ({n, a}))).sort((x, y) => y.n.length - x.n.length);

const VACIAS = new Set(['para', 'con', 'una', 'uno', 'unos', 'unas', 'los', 'las', 'del', 'que', 'por', 'favor', 'habitacion', 'cuarto', 'piso', 'necesito', 'llevar', 'traer', 'subir', 'poner']);
const claves = (s: string) => llano(s).split(/[^a-z0-9]+/).filter((x) => x.length > 2 && !VACIAS.has(x) && !/^\d+$/.test(x)).map((x) => x.replace(/(?<=[a-z]{3})e?s$/, ''));

/** «Una cuna para la 704, a las 5»: qué, a qué área y para cuándo. Lo que no se entiende queda en nulo y se pregunta. `antes`: lo que ya se ha pedido, lo último primero; de ahí aprende quién hace cada cosa. */
export function entenderPedido(texto: string, o: Pick<Oido, 'areas' | 'alias' | 'ahora' | 'zona'>, antes: {titulo: string; areaId: string}[] = []): {titulo: string; areaId: string | null; venceEn: Date | null} {
  const r = new Resto(texto.replace(/[¿?¡!]/g, ' '));
  const venceEn = leerCuando(r, o.ahora, o.zona);
  r.sacar(/^(?:(?:torre|oye|hola|por favor|porfa|necesito|quiero|que|me|pide|pidele)[, ]+)+/);
  const de = nombresDeArea(o).find(({n}) => palabra(n).test(r.llano))?.a.id ?? null;
  for (const {n} of nombresDeArea(o)) if (r.sacar(new RegExp(`^(?:a |al )(?:los |las |la |el )?${n.replace(/ +/g, ' +')}(?=[ ,:]|$)[ ,:]*(?:que )?`))) break;
  const titulo = conMayuscula(enInfinitivo(r.texto.replace(/^[,.:; ]+|[,.:; ]+$/g, '').replace(/\s+([,.])/g, '$1'))).slice(0, 120);
  const dice = claves(titulo);
  return {titulo, venceEn, areaId: de ?? antes.find((a) => claves(a.titulo).some((x) => dice.includes(x)))?.areaId ?? null};
}

export function entender(texto: string, o: Oido): Entendido {
  const r = new Resto(texto.replace(/[¿?¡!]/g, ' '));
  const t = r.llano;
  if (!t) return {tipo: 'nada'};
  const area = nombresDeArea(o).find(({n}) => palabra(n).test(t))?.a ?? null;
  const pregunta = /\?/.test(texto) || /^(quien|quienes|que |cual|cuales|como|cuando|cuanto|cuantos|cuantas|donde|hay |ver |muestra|dime|cuentame)/.test(t);

  const manda = MANDA.exec(t);
  if ((manda && !(pregunta && /^que |^dime/.test(t) && !/^que (?!hay|falta|paso|tal|puede|sabes|haces|esta|tiene|tenemos|eventos|se |notas|has |ves |encontraste|descubriste)/.test(t))) || (!pregunta && INFINITIVO.test(t))) {
    if (manda) r.sacar(MANDA);
    const urgente = r.sacar(/(?<![a-z])(?:es |muy )*(?:urgente(?:mente)?|ya mismo|ahora mismo|de inmediato|inmediatamente|cuanto antes|lo antes posible)(?![a-z])/);
    const foto = r.sacar(/(?<![a-z])(?:y )?(?:que )?(?:con|mand(?:[ea]n?|ar)(?:me)?|envi(?:[ea]n?|ar)(?:me)?|tom(?:[ea]n?|ar)) (?:una |la )?foto(?:s|grafia)?(?![a-z])/);
    const cuando = leerCuando(r, o.ahora, o.zona);
    const suyos = buscarPersona(r.llano, o.personas);
    let deArea = null as Oido['areas'][number] | null;
    if (suyos.length) r.sacar(new RegExp(`(?:^|(?<=\\s))(?:a |para )?${suyos.length === 1 && palabra(llano(suyos[0].nombre)).test(r.llano) ? llano(suyos[0].nombre).replace(/ +/g, ' +') : llano(suyos[0].nombre.split(' ')[0])}(?![a-z0-9])`));
    else {
      // El área solo se quita del texto si es a quien se le habla: «a cocina que…». En «limpiar la bodega» es parte de lo que hay que hacer.
      for (const {n, a} of nombresDeArea(o)) {
        if (r.sacar(new RegExp(`^(?:a |al |para )(?:los |las |la gente |el equipo )?(?:del? |la |el )*${n.replace(/ +/g, ' +')}(?=[ ,:]|$)`))) { deArea = a; break; }
      }
    }
    r.sacar(/^[,:. ]*(?:que |de |a que |a (?=[a-z]+(?:ar|er|ir)(?![a-z]))|por favor )?/);
    const titulo = conMayuscula(enInfinitivo(r.texto.replace(/^[,.:; ]+|[,.:; ]+$/g, '').replace(/\s+([,.])/g, '$1'))).slice(0, 120);
    const una = suyos.length === 1 ? suyos[0] : null;
    const suArea = deArea ?? (una ? (area && una.areas.includes(area.clave) ? area : o.areas.find((a) => una.areas.includes(a.clave))) : area) ?? null;
    return {
      tipo: 'orden', recuerda: Boolean(manda && /^(recuerd|recorda|avis|dile|dec|pid|ped)/.test(manda[1])), dudas: suyos.length > 1 ? suyos.map((p) => p.nombre) : [],
      borrador: {titulo, areaId: suArea?.id ?? null, usuarioId: una?.id ?? null, venceEn: cuando ?? new Date(o.ahora.getTime() + (urgente ? 0.5 : 2) * HORA), dijoHora: cuando !== null, critica: Boolean(urgente), evidencia: foto ? 'foto' : 'confirmacion'},
    };
  }

  if (/^(hola|buen[oa]s|buen dia|hey|que tal)(?![a-z])/.test(t) && t.length < 30) return {tipo: 'saludo'};
  if (/^(gracias|muchas gracias|perfecto|excelente|genial|buen trabajo|bien hecho)/.test(t)) return {tipo: 'gracias'};
  if (/(que|como) (puedes|sabes|haces|me ayudas)|^ayuda$|quien eres|para que sirves/.test(t)) return {tipo: 'puede'};
  // «¿Cómo va la ropa esta semana?» pide números; «¿cómo va la ropa?», lo de ahora.
  if (!/evento|reserva|grupo|agenda|calendario|cuaderno|cotizacion/.test(t) && (/numeros|cifras|promedio|tendencia|compara|cruza|lo normal|lo de siempre|que (notas|has notado|ves|has visto|encontraste|descubriste)/.test(t) || (area && /ayer|semana|ultimos dias|este mes/.test(t)))) return {tipo: 'numeros', areaId: area?.id ?? null, ayer: /ayer/.test(t)};
  if (/en turno|trabajando|quien(es)? (hay|esta|estan|vino|vinieron)|equipo (hoy|ahora|presente)|personal/.test(t)) return {tipo: 'turno', areaId: area?.id ?? null};
  if (/debemos|(cuant[oa]|que) (plata|dinero) (hay|tenemos)|cuanto (vale|valen|cuesta|hay invertido|hay guardado)|proveedores/.test(t)) return {tipo: 'dinero', areaId: area && !/debemos|proveedores/.test(t) ? area.id : null, debe: /debemos|proveedores/.test(t)};
  if (/cobr|debe[n]?(?![a-z])|deuda|saldo|dinero|por pagar/.test(t)) return {tipo: 'cobro'};
  const [una] = buscarPersona(t, o.personas);
  if (una) return {tipo: 'persona', usuarioId: una.id};
  // Si una aplicación y un área se llaman igual, la respuesta del área ya incluye lo que cuenta la aplicación.
  if (area && !/evento|reserva|grupo/.test(t)) return /falta|pendiente|atras|vencid|abiert/.test(t) ? {tipo: 'falta', areaId: area.id} : {tipo: 'area', areaId: area.id};
  const fuente = o.fuentes.find((f) => palabra(llano(f.nombre)).test(t) || palabra(f.clave).test(t));
  if (fuente) return {tipo: 'fuente', clave: fuente.clave};
  if (/falta|pendiente|atras|vencid|abiert|por hacer|problema|trabad|ayuda|urgente/.test(t)) return {tipo: 'falta', areaId: null};
  if (/evento|reserva|grupo|agenda|calendario|cuaderno|cotizacion|salon|que hay/.test(t)) {
    const manana = /pasado manana/.test(t) ? 2 : /manana/.test(t) ? 1 : 0;
    return {tipo: 'eventos', desde: manana, dias: manana ? 1 : /semana/.test(t) ? 7 : /mes/.test(t) ? 31 : /hoy/.test(t) ? 1 : 7};
  }
  if (/como (va|vamos|esta|estamos)|resumen|reporte|informe|novedad|que paso|que ha pasado|todo bien|estado/.test(t)) return {tipo: 'resumen'};
  return {tipo: 'nada'};
}
