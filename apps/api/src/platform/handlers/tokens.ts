import { json, HttpError, parseBody, requireAuth, type ApiEvent } from '../http.ts'
import { updateUser, NO_CHANGE, type AccessToken } from '../lib/users.ts'
import { newToken } from '../lib/tokens.ts'

const view = (tokens: AccessToken[] = []) => tokens.map(({ hash: _, ...t }) => t)

// GET /auth/tokens
export const list = (event: ApiEvent) => json(200, { tokens: view(requireAuth(event).user.tokens) })

// POST /auth/tokens { name }: única vez em que o token aparece
export async function create(event: ApiEvent) {
  const name = String(parseBody<{ name: string }>(event).name ?? '').trim().slice(0, 60)
  if (!name) throw new HttpError(400, 'Dê um nome ao token')
  const { user } = requireAuth(event)
  const { token, record } = newToken(user.email, name)
  const tokens = await updateUser(user.email, u => (u.tokens = [...(u.tokens ?? []), record]))
  return json(201, { token, tokens: view(tokens ?? []) })
}

// DELETE /auth/tokens/:id
export async function revoke(event: ApiEvent) {
  const tokens = await updateUser(requireAuth(event).user.email, u => {
    if (!u.tokens?.some(t => t.id === event.params.id)) return NO_CHANGE
    return (u.tokens = u.tokens.filter(t => t.id !== event.params.id))
  })
  if (!tokens) throw new HttpError(404, 'Token não encontrado')
  return json(200, { tokens: view(tokens) })
}
