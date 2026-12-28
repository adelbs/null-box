// Acesso à API, na mesma origem (/api). Leva o token; 401 com token = a sessão acabou → volta ao login.
import { useAuthStore } from '../store/auth'

export class ApiError extends Error {
  constructor(message: string, public status: number, public data: Record<string, unknown> = {}) { super(message) }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const token = useAuthStore.getState().token
  let res: Response
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiError('Sem conexão. Verifique a internet e tente de novo.', 0)
  }
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>
  if (res.status === 401 && token) {
    // Outra resposta pode já ter encerrado esta sessão e a pessoa entrado de novo
    if (useAuthStore.getState().token === token) useAuthStore.getState().clearLocal('Sua sessão terminou. Entre de novo.')
    throw new ApiError('Sua sessão terminou. Entre de novo.', 401, data)
  }
  if (res.status === 429) throw new ApiError('Muitas tentativas seguidas. Espere um minuto e tente de novo.', 429, data)
  if (res.status >= 500) throw new ApiError('O servidor não respondeu. Tente de novo em instantes.', res.status, data)
  if (!res.ok) throw new ApiError(String(data.message ?? `Erro ${res.status}`), res.status, data)
  return data as T
}

export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body: unknown = {}) => request<T>('POST', path, body),
  put: <T>(path: string, body: unknown = {}) => request<T>('PUT', path, body),
  delete: <T>(path: string) => request<T>('DELETE', path),
}
