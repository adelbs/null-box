// Código de login: geração, hash e conferência. O código em si só existe no e-mail enviado.
import { createHash, randomInt, timingSafeEqual } from 'node:crypto'
import type { User } from './users.ts'

export const MAX_ATTEMPTS = 3
export const OTP_TTL_MS = 10 * 60 * 1000
export const LOCK_MS = 10 * 60 * 1000
export const COOLDOWN_SECONDS = 60

const sha256 = (text: string) => createHash('sha256').update(text).digest()

// Sempre texto, nunca número: "042913" é um código válido
export const generateCode = () => String(randomInt(0, 1_000_000)).padStart(6, '0')

export const newOtp = (code: string, now = Date.now()) => ({
  hash: sha256(code).toString('hex'),
  sentAt: new Date(now).toISOString(),
  expiresAt: new Date(now + OTP_TTL_MS).toISOString(),
})

export function codeMatches(otp: { hash: string }, code: string): boolean {
  const stored = Buffer.from(otp.hash, 'hex')
  const given = sha256(code)
  return stored.length === given.length && timingSafeEqual(stored, given)
}

export const isWaiting = (otp: User['otp'], now = Date.now()) => !!otp && now - Date.parse(otp.sentAt) < COOLDOWN_SECONDS * 1000

export const isLocked = (attempts: User['otpAttempts'], now = Date.now()) =>
  !!attempts.lockedAt && now - Date.parse(attempts.lockedAt) < LOCK_MS

// Erros com mais de 10 min não contam: a tela não mostra quantas tentativas restam, então um erro de outro dia não
// pode bloquear a pessoa no primeiro engano de hoje.
export function countFailure(attempts: User['otpAttempts'], now = Date.now()): User['otpAttempts'] {
  const last = attempts.lockedAt ?? attempts.lastFailedAt
  const recent = !!last && now - Date.parse(last) < LOCK_MS
  const count = (recent ? attempts.count : 0) + 1
  const at = new Date(now).toISOString()
  return { count, lastFailedAt: at, lockedAt: count >= MAX_ATTEMPTS ? at : null }
}
