// Rotas privadas: JWT no cabeçalho e sessão do aparelho ainda existente no arquivo do usuário.
import { HttpError, type ApiEvent } from '../http.ts'
import { verifyToken } from './jwt.ts'
import { readUser, updateUser, NO_CHANGE, type Session, type User } from './users.ts'
import { TOKEN_PREFIX, userOfToken } from './tokens.ts'
import { activeSessions, TOUCH_INTERVAL_MS } from './sessions.ts'

/** sessionId vazio = acesso por token */
export interface AuthContext { user: User; sessionId: string }

export async function authenticate(event: ApiEvent, acceptToken = false): Promise<AuthContext> {
  const raw = event.headers.authorization?.match(/^Bearer (.+)$/i)?.[1]
  if (!raw) throw new HttpError(401, 'Não autenticado')
  if (raw.startsWith(TOKEN_PREFIX)) {
    const owner = acceptToken ? await userOfToken(raw) : null
    if (!owner) throw new HttpError(401, 'Token de acesso inválido')
    return { user: owner, sessionId: '' }
  }
  const token = await verifyToken(raw)
  const user = token && await readUser(token.email)
  const session = user && activeSessions(user).find(s => s.id === token.sid)
  if (!session) throw new HttpError(401, 'Sessão encerrada')
  await touchSession(user.email, session)
  return { user, sessionId: session.id }
}

async function touchSession(email: string, session: Session) {
  if (Date.now() - Date.parse(session.lastSeenAt) < TOUCH_INTERVAL_MS) return
  await updateUser(email, user => {
    const current = user.sessions.find(s => s.id === session.id)
    if (!current) return NO_CHANGE
    current.lastSeenAt = new Date().toISOString()
    return true
  }).catch((e: Error) => console.error('[sessão] último acesso não gravado:', e.name))
}
