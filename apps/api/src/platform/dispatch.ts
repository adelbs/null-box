// Roteador: escolhe a rota, exige login no que não é público e converte erros em resposta.
import { json, HttpError, type ApiEvent, type ApiResponse, type Handler } from './http.ts'
import { authenticate } from './lib/auth.ts'

export interface Route {
  method: string
  /** Sem o prefixo /api. Parâmetros com dois-pontos: /itens/:id */
  path: string
  /** true = não exige login; o handler precisa de outra proteção (código, HMAC, token de link) */
  public?: boolean
  /** true = também aceita token de acesso (lib/tokens.ts), além do login */
  token?: boolean
  load: () => Promise<Handler> | Handler
}

export type Dispatch = (event: Omit<ApiEvent, 'params' | 'auth'>) => Promise<ApiResponse>

export const stripApiPrefix = (path: string) => (path === '/api' ? '/' : path.startsWith('/api/') ? path.slice(4) : path)

const segments = (path: string) => path.split('/').filter(Boolean)

export function matchRoute(routes: Route[], method: string, path: string) {
  const parts = segments(path)
  for (const route of routes) {
    const pattern = segments(route.path)
    if (route.method !== method || pattern.length !== parts.length) continue
    const params: Record<string, string> = {}
    const ok = pattern.every((p, i) => {
      if (!p.startsWith(':')) return p === parts[i]
      try { params[p.slice(1)] = decodeURIComponent(parts[i]!) } catch { return false }
      return true
    })
    if (ok) return { route, params }
  }
  return null
}

export const createDispatch = (routes: Route[]): Dispatch => async event => {
  const path = stripApiPrefix(event.path)
  try {
    const matched = matchRoute(routes, event.method, path)
    if (!matched) return json(404, { message: 'Rota inexistente' })
    const full: ApiEvent = { ...event, path, params: matched.params }
    if (!matched.route.public) full.auth = await authenticate(full, matched.route.token)
    const handler = await matched.route.load()
    return await handler(full)
  } catch (e) {
    if (e instanceof HttpError) return json(e.statusCode, { message: e.message, ...e.data })
    console.error(e)
    return json(500, { message: 'Erro interno' })
  }
}
