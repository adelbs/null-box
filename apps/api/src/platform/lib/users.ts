// Um arquivo por usuário em config/users/{email}.json. Sem cadastro público: usuários são criados por npm run user:add.
import { readJson, updateJson, NO_CHANGE } from './storage.ts'

export interface Session {
  id: string
  /** "Chrome no Mac", "Safari no iPhone (app instalado)"… */
  device: string
  createdAt: string
  lastSeenAt: string
}

export interface AccessToken { id: string; name: string; hash: string; createdAt: string; lastUsedAt: string | null }

export interface User {
  email: string
  name: string
  createdAt: string
  lastLoginAt: string | null
  /** Código pendente: só o hash é guardado */
  otp: { hash: string; expiresAt: string; sentAt: string } | null
  otpAttempts: { count: number; lastFailedAt: string | null; lockedAt: string | null }
  sessions: Session[]
  tokens?: AccessToken[]
}

export const userKey = (email: string) => `config/users/${email}.json`

export const readUser = (email: string) => readJson<User>(userKey(email))

/** Toda alteração do usuário passa por aqui: gravar direto apagaria o contador de erros do login */
export const updateUser = <R>(email: string, mutate: (user: User) => R | typeof NO_CHANGE) => updateJson<User, R>(userKey(email), mutate)

export { NO_CHANGE }

// O e-mail vira parte do caminho do arquivo: só caracteres de e-mail, sem barras nem ".."
const EMAIL_RE = /^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/

export function normalizeEmail(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const email = raw.trim().toLowerCase()
  return email.length <= 254 && !email.includes('..') && EMAIL_RE.test(email) ? email : null
}
