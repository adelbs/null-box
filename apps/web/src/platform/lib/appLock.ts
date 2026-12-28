// Bloqueio local do app por PIN de 4 dígitos (e biometria opcional via WebAuthn) — só neste aparelho.
// Protege contra alguém que pegue o celular/computador desbloqueado; não contra acesso técnico ao aparelho
// (o JWT fica no localStorage). O backend não participa.

const STORAGE_KEY = 'appLock'

export const PIN_LENGTH = 4
export const MAX_ATTEMPTS = 5
/** Depois de quanto tempo em segundo plano o app volta a pedir o PIN */
export const LOCK_AFTER_MS = 5 * 60 * 1000

export interface LockData {
  salt: string
  hash: string
  failedAttempts: number
  biometricCredentialId: string | null
}

export function loadLock(): LockData | null {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as LockData | null } catch { return null }
}
export const saveLock = (data: LockData) => localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
export const clearLock = () => localStorage.removeItem(STORAGE_KEY)

const toHex = (buf: ArrayBuffer | Uint8Array) => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('')
const fromHex = (hex: string) => new Uint8Array(hex.match(/../g)!.map(h => parseInt(h, 16)))

export const newSalt = () => toHex(crypto.getRandomValues(new Uint8Array(16)))

// PBKDF2 quando há WebCrypto (HTTPS/localhost). Em contexto inseguro (dev por http://IP) cai num hash simples
// só para não guardar o PIN em texto puro.
export async function hashPin(pin: string, salt: string): Promise<string> {
  if (globalThis.crypto?.subtle) {
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits'])
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: fromHex(salt), iterations: 100_000 }, key, 256)
    return toHex(bits)
  }
  let h = 0x811c9dc5
  for (const ch of salt + pin) { h ^= ch.charCodeAt(0); h = Math.imul(h, 0x01000193) >>> 0 }
  return 'fnv-' + h.toString(16)
}

export const isValidPin = (pin: string) => new RegExp(`^\\d{${PIN_LENGTH}}$`).test(pin)

// ── Biometria (WebAuthn, autenticador do próprio aparelho; verificação só local) ──

export async function isBiometricAvailable(): Promise<boolean> {
  try {
    return !!window.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()
  } catch { return false }
}

const b64url = (buf: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const fromB64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))

export async function registerBiometric(userName: string): Promise<string> {
  const credential = await navigator.credentials.create({
    publicKey: {
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      rp: { name: __APP_NAME__, id: location.hostname },
      user: { id: crypto.getRandomValues(new Uint8Array(16)), name: userName, displayName: userName },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
      attestation: 'none',
      timeout: 60_000,
    },
  }) as PublicKeyCredential
  return b64url(credential.rawId)
}

/** true só se o aparelho confirmou a verificação do usuário (flag UV) */
export async function verifyBiometric(credentialId: string): Promise<boolean> {
  const assertion = await navigator.credentials.get({
    publicKey: {
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      rpId: location.hostname,
      allowCredentials: [{ type: 'public-key', id: fromB64url(credentialId) }],
      userVerification: 'required',
      timeout: 60_000,
    },
  }) as PublicKeyCredential
  const flags = new Uint8Array((assertion.response as AuthenticatorAssertionResponse).authenticatorData)[32] ?? 0
  return (flags & 0x04) !== 0
}
