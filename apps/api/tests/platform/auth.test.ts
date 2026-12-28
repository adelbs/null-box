import { describe, it, expect, vi, afterEach } from 'vitest'
import { askCode, call, createUser, login, verify, wrong } from '../helpers.ts'
import { readUser, updateUser } from '../../src/platform/lib/users.ts'
import { COOLDOWN_SECONDS } from '../../src/platform/lib/otp.ts'
import { deviceLabel } from '../../src/platform/lib/sessions.ts'

const EMAIL = 'pessoa@teste.com'
const MIN = 60_000
const later = (ms: number) => vi.setSystemTime(Date.now() + ms)
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs() })
const freeze = () => vi.useFakeTimers({ toFake: ['Date'] })

describe('login por código', () => {
  it('login completo: cria a sessão e o token abre rotas privadas', async () => {
    await createUser(EMAIL)
    const token = await login(EMAIL)
    expect((await call('GET', '/api/auth/me', { token })).body).toEqual({ email: EMAIL, name: 'Teste' })
    const user = await readUser(EMAIL)
    expect(user).toMatchObject({ otp: null, otpAttempts: { count: 0, lockedAt: null } })
    expect(user!.sessions).toHaveLength(1)
  })

  it('guarda só o hash, e o código serve uma vez', async () => {
    await createUser(EMAIL)
    const code = (await askCode(EMAIL))!
    expect(JSON.stringify(await readUser(EMAIL))).not.toContain(code)
    expect((await verify(EMAIL, code)).status).toBe(200)
    expect((await verify(EMAIL, code)).status).toBe(401)
  })

  it('código vale 10 minutos', async () => {
    freeze(); await createUser(EMAIL)
    const code = (await askCode(EMAIL))!
    later(10 * MIN + 1)
    expect((await verify(EMAIL, code)).status).toBe(401)
  })

  it('reenvio só depois da espera', async () => {
    freeze(); await createUser(EMAIL)
    expect(await askCode(EMAIL)).not.toBeNull()
    expect(await askCode(EMAIL)).toBeNull()
    later(COOLDOWN_SECONDS * 1000)
    expect(await askCode(EMAIL)).not.toBeNull()
  })

  it('3 erros bloqueiam por 10 minutos, mesmo com o código certo, e depois libera', async () => {
    freeze(); await createUser(EMAIL)
    const code = (await askCode(EMAIL))!
    for (let i = 0; i < 3; i++) await verify(EMAIL, wrong(code))
    expect((await verify(EMAIL, code)).status).toBe(401)
    later(5 * MIN)
    expect(await askCode(EMAIL)).toBeNull()
    later(5 * MIN)
    expect((await verify(EMAIL, (await askCode(EMAIL))!)).status).toBe(200)
  })

  it('erros com mais de 10 minutos não contam', async () => {
    freeze(); await createUser(EMAIL)
    let code = (await askCode(EMAIL))!
    await verify(EMAIL, wrong(code)); await verify(EMAIL, wrong(code))
    later(11 * MIN)
    code = (await askCode(EMAIL))!
    await verify(EMAIL, wrong(code))
    expect((await verify(EMAIL, code)).status).toBe(200)
  })
})

describe('nenhuma resposta revela se o e-mail existe', () => {
  it('mesma sequência com e-mail existente e inexistente: status e corpo iguais em todos os passos', async () => {
    freeze(); await createUser(EMAIL)
    const run = async (email: string) => {
      const steps = []
      const ask = () => call('POST', '/api/auth/request-otp', { body: { email } })
      steps.push(await ask(), await ask())
      for (let i = 0; i < 4; i++) steps.push(await verify(email, 'abc'))
      steps.push(await ask())
      return steps
    }
    const [known, unknown, invalid] = [await run(EMAIL), await run('ninguem@teste.com'), await run('sem-arroba')]
    expect(known).toEqual(unknown)
    expect(known).toEqual(invalid)
    expect((await readUser(EMAIL))!.otpAttempts.lockedAt).not.toBeNull() // o caso "bloqueado" foi exercitado
    expect(await readUser('ninguem@teste.com')).toBeNull()
  })

  it('falha no envio: mesma resposta, e-mail fora do log e novo pedido liberado', async () => {
    await createUser(EMAIL)
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(console.log).mockImplementationOnce(() => { throw new Error(`Email address is not verified: ${EMAIL}`) })
    const res = await call('POST', '/api/auth/request-otp', { body: { email: EMAIL } })
    expect(res.status).toBe(200)
    expect(error.mock.calls.flat().join(' ')).not.toContain(EMAIL)
    expect(error).toHaveBeenCalled()
    expect(await askCode(EMAIL)).not.toBeNull()
    error.mockRestore()
  })
})

describe('sessões', () => {
  it('sair encerra só este aparelho; sair dos outros mantém este', async () => {
    vi.stubEnv('OTP_SKIP_COOLDOWN', 'true')
    await createUser(EMAIL)
    const [a, b, c] = [await login(EMAIL), await login(EMAIL), await login(EMAIL)]
    const { sessions } = (await call('GET', '/api/auth/sessions', { token: b })).body
    expect(sessions).toHaveLength(3)
    expect(sessions[0]).toMatchObject({ current: true, device: 'Chrome no Mac' })

    await call('POST', '/api/auth/logout', { token: a })
    expect((await call('GET', '/api/auth/me', { token: a })).status).toBe(401)
    expect((await call('POST', '/api/auth/sessions/logout-others', { token: b })).body.sessions).toHaveLength(1)
    expect((await call('GET', '/api/auth/me', { token: c })).status).toBe(401)
    expect((await call('GET', '/api/auth/me', { token: b })).status).toBe(200)
  })

  it('sair de um aparelho pelo id; id desconhecido é 404', async () => {
    vi.stubEnv('OTP_SKIP_COOLDOWN', 'true')
    await createUser(EMAIL)
    const [a, b] = [await login(EMAIL), await login(EMAIL)]
    const other = (await call('GET', '/api/auth/sessions', { token: b })).body.sessions[1].id
    expect((await call('DELETE', `/api/auth/sessions/${other}`, { token: b })).body.sessions).toHaveLength(1)
    expect((await call('GET', '/api/auth/me', { token: a })).status).toBe(401)
    expect((await call('DELETE', '/api/auth/sessions/nada', { token: b })).status).toBe(404)
  })

  it('último acesso é gravado no máximo a cada 5 minutos', async () => {
    freeze(); await createUser(EMAIL)
    const token = await login(EMAIL)
    const seen = async () => { await call('GET', '/api/auth/me', { token }); return (await readUser(EMAIL))!.sessions[0]!.lastSeenAt }
    const first = await seen()
    later(4 * MIN); expect(await seen()).toBe(first)
    later(MIN); expect(await seen()).not.toBe(first)
  })

  it('sem token, token adulterado e usuário removido: 401', async () => {
    expect((await call('GET', '/api/auth/me')).status).toBe(401)
    expect((await call('GET', '/api/auth/me', { token: 'abc.def.ghi' })).status).toBe(401)
    await createUser(EMAIL)
    const token = await login(EMAIL)
    await updateUser(EMAIL, u => { u.sessions = [] })
    expect((await call('GET', '/api/auth/me', { token })).status).toBe(401)
  })

  it('nome do aparelho', () => {
    expect(deviceLabel('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Mobile/15E148 Safari/604.1', true)).toBe('Safari no iPhone (app instalado)')
    expect(deviceLabel('Mozilla/5.0 (Linux; Android 14) Chrome/130.0 Mobile Safari/537.36')).toBe('Chrome no Android')
    expect(deviceLabel()).toBe('Aparelho desconhecido')
  })
})

it('corpo que não é um objeto JSON: 400', async () => {
  for (const rawBody of ['{', 'null', '[]', '"x"']) expect((await call('POST', '/api/auth/verify-otp', { rawBody })).status).toBe(400)
})
