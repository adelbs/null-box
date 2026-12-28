// Token de acesso para programas (ex.: um script). Mostrado uma vez; no arquivo do usuário fica só o hash.
// Só abre rotas marcadas com token: true. O e-mail vai dentro do token para achar o arquivo sem precisar de um índice.
import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'
import { normalizeEmail, readUser, updateUser, NO_CHANGE, type AccessToken, type User } from './users.ts'
import { TOUCH_INTERVAL_MS } from './sessions.ts'

export const TOKEN_PREFIX = 'tk_'
const sha256 = (text: string) => createHash('sha256').update(text).digest()

export function newToken(email: string, name: string): { token: string; record: AccessToken } {
  const token = `${TOKEN_PREFIX}${Buffer.from(email).toString('base64url')}.${randomBytes(32).toString('base64url')}`
  return { token, record: { id: randomUUID(), name, hash: sha256(token).toString('hex'), createdAt: new Date().toISOString(), lastUsedAt: null } }
}

export async function userOfToken(token: string): Promise<User | null> {
  const email = normalizeEmail(Buffer.from(token.slice(TOKEN_PREFIX.length).split('.')[0] ?? '', 'base64url').toString())
  const user = email && await readUser(email)
  const record = user && user.tokens?.find(t => timingSafeEqual(Buffer.from(t.hash, 'hex'), sha256(token)))
  if (!record) return null
  if (!record.lastUsedAt || Date.now() - Date.parse(record.lastUsedAt) >= TOUCH_INTERVAL_MS) {
    await updateUser(email, u => {
      const current = u.tokens?.find(t => t.id === record.id)
      if (!current) return NO_CHANGE
      current.lastUsedAt = new Date().toISOString()
      return true
    }).catch((e: Error) => console.error('[token] último uso não gravado:', e.name))
  }
  return user
}
