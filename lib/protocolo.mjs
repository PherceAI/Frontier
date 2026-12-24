// Lo único que comparten la app central y cada aplicación: cómo se reconocen entre ellas.
// Este archivo se copia tal cual en cada aplicación conectada. No necesita instalar nada.
//
// No hay claves que repartir. La central firma con una llave que nunca sale de su servidor, y cada aplicación
// comprueba la firma con la mitad pública, que lee de la dirección https de la central. Al revés es igual: una
// aplicación que manda avisos firma con la suya, y la central lee la mitad pública de la dirección de esa aplicación.
//
//  - Llamada: una le habla a la otra, de servidor a servidor. La firma cubre para quién es, el método, la ruta,
//    la hora y el contenido. Vale 2 minutos y una sola vez.
//  - Pase: lo que lleva el teléfono de una persona para entrar a una aplicación. Vale 1 minuto y una sola vez.
import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync, randomBytes, sign, verify } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

const LLAMADA_S = 120
const PASE_S = 60
const ahora = () => Math.floor(Date.now() / 1000)
const resumen = t => createHash('sha256').update(t).digest('base64url')
const texto = (...partes) => Buffer.from(partes.join('\n'))

/** Una llave nueva. `privada` se guarda con los datos del servidor y no sale de ahí; `publica` la puede ver cualquiera. */
export function crearLlave() {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519')
  return { privada: privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64url'), publica: publicKey.export({ type: 'spki', format: 'der' }).toString('base64url') }
}
/** La de este servidor: la primera vez se crea y queda en ese archivo, junto a los datos. */
export function llaveEn(archivo) {
  try {
    mkdirSync(dirname(archivo), { recursive: true })
    writeFileSync(archivo, JSON.stringify(crearLlave()), { flag: 'wx', mode: 0o600 })
  } catch (e) {
    if (e.code !== 'EEXIST') throw e
  }
  return JSON.parse(readFileSync(archivo, 'utf8'))
}
const firma = (privada, dato) => sign(null, dato, createPrivateKey({ key: Buffer.from(privada, 'base64url'), type: 'pkcs8', format: 'der' })).toString('base64url')
function vale(publica, dato, f) {
  try {
    const llave = createPublicKey({ key: Buffer.from(publica, 'base64url'), type: 'spki', format: 'der' })
    return llave.asymmetricKeyType === 'ed25519' && verify(null, dato, llave, Buffer.from(f, 'base64url'))
  } catch {
    return false
  }
}

// En globalThis porque Next puede cargar este archivo más de una vez.
const llaves = (globalThis.__zeusLlaves ??= new Map())
/** La mitad pública del otro, leída de su propia dirección. Se recuerda; con `otraVez` se vuelve a leer, por si cambió. */
async function publicaDe(direccion, otraVez) {
  const l = llaves.get(direccion)
  if (l && !(otraVez && Date.now() - l.leida > 10000)) return l.publica
  const leida = Date.now()
  const pedida = fetch(direccion, { signal: AbortSignal.timeout(6000), redirect: 'error', cache: 'no-store' })
    .then(r => r.json())
    .then(d => (typeof d?.publica === 'string' ? d.publica : null))
    .catch(() => null)
    .then(async p => {
      if (p) return p
      if (llaves.get(direccion)?.publica === pedida) llaves.delete(direccion) // no contestó: la próxima vez se intenta de nuevo
      return l ? l.publica : null
    })
  llaves.set(direccion, { publica: pedida, leida })
  return pedida
}
async function comprobar(direccion, dato, f) {
  const p = await publicaDe(direccion)
  if (p && vale(p, dato, f)) return true
  const otra = await publicaDe(direccion, true)
  return !!otra && otra !== p && vale(otra, dato, f)
}

// Lo ya usado se recuerda hasta que vence.
const usados = (globalThis.__zeusUsados ??= new Map())
function primeraVez(id, hasta) {
  const t = ahora()
  if (usados.size > 500) for (const [k, v] of usados) if (v < t) usados.delete(k)
  if (usados.has(id)) return false
  usados.set(id, hasta)
  return true
}

/** `para`: a quién va dirigida ('central' o la aplicación). Así, una llamada hecha a una no sirve en otra. */
export function firmar(privada, para, metodo, ruta, cuerpo = '') {
  const t = ahora()
  const n = randomBytes(12).toString('base64url')
  return `${t}.${n}.${firma(privada, texto('llamada', para, metodo, ruta, t, n, resumen(cuerpo)))}`
}

/** `direccion`: de dónde se lee la mitad pública de quien firma. `para`: quién soy yo. */
export async function firmaValida(direccion, para, recibida, metodo, ruta, cuerpo = '') {
  const [t, n, f] = String(recibida ?? '').split('.')
  if (!t || !n || !f || !(Math.abs(ahora() - Number(t)) <= LLAMADA_S)) return false
  if (!(await comprobar(direccion, texto('llamada', para, metodo, ruta, t, n, resumen(cuerpo)), f))) return false
  return primeraVez('l' + n, ahora() + 2 * LLAMADA_S)
}

/** Datos: { app, id (de la persona en esa aplicación), nombre, rol, ir } */
export function crearPase(privada, datos) {
  const cuerpo = Buffer.from(JSON.stringify({ ...datos, n: randomBytes(12).toString('base64url'), v: ahora() + PASE_S })).toString('base64url')
  return `${cuerpo}.${firma(privada, texto('pase', cuerpo))}`
}

/** Devuelve los datos del pase, o null si está vencido, usado, alterado o es de otra aplicación. */
export async function leerPase(direccion, app, pase) {
  const [cuerpo, f] = String(pase ?? '').split('.')
  if (!cuerpo || !f) return null
  let d
  try {
    d = JSON.parse(Buffer.from(cuerpo, 'base64url').toString('utf8'))
  } catch {
    return null
  }
  if (d?.app !== app || !d.id || !(d.v > ahora() && d.v <= ahora() + 2 * PASE_S)) return null
  if (!(await comprobar(direccion, texto('pase', cuerpo), f))) return null
  return primeraVez('p' + d.n, d.v) ? { ...d, ir: rutaInterna(d.ir) } : null
}

/** Solo rutas de la propia aplicación: nunca otra dirección. */
export function rutaInterna(r) {
  return typeof r === 'string' && /^\/(?![/\\])[^\s\\]{0,300}$/.test(r) ? r : '/'
}
