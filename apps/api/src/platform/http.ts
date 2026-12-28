// Formato de requisição e resposta comum aos handlers, igual no servidor local e na Lambda.
import type { AuthContext } from './lib/auth.ts'
import { APP_VERSION } from './lib/version.ts'

export interface ApiEvent {
  method: string
  /** Caminho já sem o prefixo /api */
  path: string
  /** Nomes em minúsculas */
  headers: Record<string, string | undefined>
  params: Record<string, string>
  query: Record<string, string | undefined>
  /** Corpo cru: necessário para validar assinatura de webhook */
  rawBody: string | null
  /** Preenchido pelo roteador em toda rota não pública */
  auth?: AuthContext
}

export interface ApiResponse {
  statusCode: number
  headers: Record<string, string>
  body: string
}

export type Handler = (event: ApiEvent) => Promise<ApiResponse> | ApiResponse

/** Usuário logado. Em rota não pública o roteador garante que existe. */
export function requireAuth(event: ApiEvent): AuthContext {
  if (!event.auth) throw new HttpError(401, 'Não autenticado')
  return event.auth
}

export function json(statusCode: number, body: unknown): ApiResponse {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-App-Version': APP_VERSION },
    body: JSON.stringify(body),
  }
}

/** Erro com status HTTP: lançado em qualquer ponto e convertido em resposta pelo roteador */
export class HttpError extends Error {
  statusCode: number
  data?: Record<string, unknown>
  constructor(statusCode: number, message: string, data?: Record<string, unknown>) {
    super(message)
    this.statusCode = statusCode
    this.data = data
  }
}

export function parseBody<T extends object>(event: ApiEvent): Partial<T> {
  if (!event.rawBody) return {}
  let body: unknown
  try { body = JSON.parse(event.rawBody) } catch { throw new HttpError(400, 'JSON inválido') }
  if (typeof body !== 'object' || body === null || Array.isArray(body)) throw new HttpError(400, 'JSON inválido')
  return body as Partial<T>
}

export function lowerHeaders(headers: Record<string, string | string[] | undefined> = {}) {
  const out: Record<string, string | undefined> = {}
  for (const [k, v] of Object.entries(headers)) out[k.toLowerCase()] = Array.isArray(v) ? v.join(',') : v
  return out
}
