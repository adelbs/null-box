import { vi } from 'vitest'
import { dispatch } from '../src/router.ts'
import { readText, writeJsonIf } from '../src/platform/lib/storage.ts'
import { userKey, type User } from '../src/platform/lib/users.ts'
import { newUser } from '../../../scripts/new-user.mjs'

/** Cria (ou recria) o usuário */
export async function createUser(email: string, changes: Partial<User> = {}) {
  await writeJsonIf(userKey(email), { ...newUser(email, 'Teste'), ...changes }, (await readText(userKey(email)))?.etag ?? null)
}

export async function call(method: string, path: string, opts: { body?: unknown; rawBody?: string; token?: string } = {}) {
  const res = await dispatch({
    method, path, query: {},
    headers: { 'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/130.0', ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}) },
    rawBody: opts.rawBody ?? (opts.body === undefined ? null : JSON.stringify(opts.body)),
  })
  return { status: res.statusCode, headers: res.headers, body: JSON.parse(res.body) }
}

/** Pede o código e o lê do console. null = nenhum foi enviado. */
export async function askCode(email: string): Promise<string | null> {
  const log = vi.mocked(console.log)
  log.mockClear()
  await call('POST', '/api/auth/request-otp', { body: { email } })
  return log.mock.calls.join('\n').match(/Código: (\d{6})/)?.[1] ?? null
}

export const verify = (email: string, code: string) => call('POST', '/api/auth/verify-otp', { body: { email, code } })

export async function login(email: string): Promise<string> {
  return (await verify(email, (await askCode(email))!)).body.token
}

export const wrong = (code: string) => (code === '000000' ? '000001' : '000000')
