// Güvenlik terminali cihaz kimliği.
// Eşleştirmede tarayıcı DIŞA AKTARILAMAZ (non-extractable) bir ECDSA P-256 anahtar
// çifti üretir ve IndexedDB'de saklar. Özel anahtar JavaScript ile okunamaz; yalnızca
// imza üretmek için kullanılabilir. Sunucu açık anahtarla imzayı doğrular.
// Sınır: aynı tarayıcı profiline erişimi olan biri imza üretebilir (bkz. docs/guvenlik-ve-rls.md).

const DB_NAME = 'uss-terminal'
const STORE = 'cihaz'
const KEY = 'kimlik'

export interface TerminalDevice {
  terminalDeviceId: string
  terminalCode: string
  keyPair: CryptoKeyPair
  pairedAt: string
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function tx<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest): Promise<T> {
  const db = await openDb()
  return new Promise<T>((resolve, reject) => {
    const request = fn(db.transaction(STORE, mode).objectStore(STORE))
    request.onsuccess = () => resolve(request.result as T)
    request.onerror = () => reject(request.error)
  })
}

export async function loadTerminalDevice(): Promise<TerminalDevice | null> {
  try {
    return (await tx<TerminalDevice | undefined>('readonly', (s) => s.get(KEY))) ?? null
  } catch {
    return null
  }
}

export async function saveTerminalDevice(device: TerminalDevice): Promise<void> {
  await tx('readwrite', (s) => s.put(device, KEY))
}

export async function clearTerminalDevice(): Promise<void> {
  await tx('readwrite', (s) => s.delete(KEY))
}

export async function generateDeviceKeys(): Promise<{ keyPair: CryptoKeyPair; publicJwk: JsonWebKey }> {
  const keyPair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify'])
  const publicJwk = await crypto.subtle.exportKey('jwk', keyPair.publicKey)
  return { keyPair, publicJwk: { kty: publicJwk.kty, crv: publicJwk.crv, x: publicJwk.x, y: publicJwk.y } }
}

function toBase64Url(bytes: ArrayBuffer): string {
  let s = ''
  new Uint8Array(bytes).forEach((b) => (s += String.fromCharCode(b)))
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** "<session_id>|<terminal_cihaz_id>|<zaman_damgasi>" mesajını cihaz anahtarıyla imzalar. */
export async function signTerminalProof(device: TerminalDevice, sessionId: string) {
  const timestamp = Date.now()
  const message = `${sessionId}|${device.terminalDeviceId}|${timestamp}`
  const signature = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    device.keyPair.privateKey,
    new TextEncoder().encode(message),
  )
  return { terminal_cihaz_id: device.terminalDeviceId, zaman_damgasi: timestamp, imza: toBase64Url(signature) }
}

/** JWT gövdesinden oturum kimliğini okur (yalnızca imzalanacak mesaj için; sunucu ayrıca doğrular). */
export function sessionIdFromJwt(jwt: string): string {
  const payload = jwt.split('.')[1]
  const json = atob(payload.replace(/-/g, '+').replace(/_/g, '/'))
  return (JSON.parse(json) as { session_id?: string }).session_id ?? ''
}
