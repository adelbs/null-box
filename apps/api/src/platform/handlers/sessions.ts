// Usuário logado e aparelhos conectados.
import { json, HttpError, requireAuth, type ApiEvent } from '../http.ts'
import { updateUser, NO_CHANGE, type Session } from '../lib/users.ts'
import { activeSessions, revokeSessions } from '../lib/sessions.ts'

const view = (sessions: Session[], currentId: string) => sessions
  .map(s => ({ ...s, current: s.id === currentId }))
  .sort((a, b) => Number(b.current) - Number(a.current) || b.lastSeenAt.localeCompare(a.lastSeenAt))

// GET /auth/me
export function me(event: ApiEvent) {
  const { user } = requireAuth(event)
  return json(200, { email: user.email, name: user.name })
}

// GET /auth/sessions
export function list(event: ApiEvent) {
  const { user, sessionId } = requireAuth(event)
  return json(200, { sessions: view(activeSessions(user), sessionId) })
}

// DELETE /auth/sessions/:id
export async function revoke(event: ApiEvent) {
  const { user, sessionId } = requireAuth(event)
  const id = event.params.id ?? ''
  const sessions = await updateUser(user.email, u => {
    if (!u.sessions.some(s => s.id === id)) return NO_CHANGE
    revokeSessions(u, s => s.id === id)
    return u.sessions
  })
  if (!sessions) throw new HttpError(404, 'Aparelho não encontrado')
  return json(200, { sessions: view(sessions, sessionId) })
}

// POST /auth/sessions/logout-others
export async function logoutOthers(event: ApiEvent) {
  const { user, sessionId } = requireAuth(event)
  const sessions = await updateUser(user.email, u => { revokeSessions(u, s => s.id !== sessionId); return u.sessions })
  return json(200, { sessions: view(sessions ?? [], sessionId) })
}

// POST /auth/logout
export async function logout(event: ApiEvent) {
  const { user, sessionId } = requireAuth(event)
  await updateUser(user.email, u => { revokeSessions(u, s => s.id === sessionId); return true })
  return json(200, { ok: true })
}
