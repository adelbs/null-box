// Escrita condicional, na pasta local e no S3 (cliente simulado com ETag, If-Match e If-None-Match)
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { newUser } from '../../../../scripts/new-user.mjs'

const s3 = vi.hoisted(() => ({ files: new Map<string, { body: string; etag: string }>(), version: 0, failWith: 0, puts: 0 }))
vi.mock('@aws-sdk/client-s3', async original => {
  const fail = (name: string, status: number) => { throw Object.assign(new Error(name), { name, $metadata: { httpStatusCode: status } }) }
  class S3Client {
    async send(command: { constructor: { name: string }; input: { Key: string; Body: string; IfMatch?: string; IfNoneMatch?: string } }) {
      const { Key, Body, IfMatch, IfNoneMatch } = command.input
      await new Promise(r => setTimeout(r, 1)) // rede: as requisições simultâneas se intercalam
      const file = s3.files.get(Key)
      if (command.constructor.name === 'GetObjectCommand') {
        if (!file) return fail('NoSuchKey', 404)
        return { ETag: file.etag, Body: { transformToString: async () => file.body } }
      }
      s3.puts++
      if (s3.failWith) fail('Erro', s3.failWith)
      if (IfMatch && !file) fail('NoSuchKey', 404)
      if ((IfMatch && file!.etag !== IfMatch) || (IfNoneMatch && file)) fail('PreconditionFailed', 412)
      s3.files.set(Key, { body: Body, etag: `"${++s3.version}"` })
      return {}
    }
  }
  return { ...(await original<object>()), S3Client }
})

// Cada carga é uma instância separada da Lambda. Uma de cada vez: juntas, dividiriam os módulos (e a mesma fila).
async function instance() {
  vi.resetModules()
  return {
    ...(await import('../../src/platform/lib/storage.ts')),
    ...(await import('../../src/platform/lib/users.ts')),
    ...(await import('../../src/platform/handlers/otp.ts')),
    ...(await import('../../src/platform/lib/otp.ts')),
  }
}

describe.each(['local', 's3'])('dados (%s)', mode => {
  beforeEach(() => {
    Object.assign(s3, { version: 0, failWith: 0, puts: 0 })
    s3.files.clear()
    if (mode === 's3') { vi.stubEnv('LOCAL_DATA_DIR', undefined); vi.stubEnv('DATA_BUCKET', 'teste') }
  })
  afterEach(() => { vi.unstubAllEnvs() })

  it('gravações simultâneas de instâncias diferentes: nenhuma se perde', async () => {
    const all: Awaited<ReturnType<typeof instance>>[] = []
    for (let i = 0; i < 5; i++) all.push(await instance())
    await all[0]!.writeJsonIf('a.json', { list: [] }, null)
    await Promise.all(all.map((m, i) => m.updateJson<{ list: number[] }, void>('a.json', d => { d.list.push(i) })))
    expect((await all[0]!.readJson<{ list: number[] }>('a.json'))!.list.sort()).toEqual([0, 1, 2, 3, 4])
  })

  it('10 códigos errados em paralelo não escapam do limite de 3', async () => {
    const email = `paralelo-${mode}@teste.com`
    const all: Awaited<ReturnType<typeof instance>>[] = []
    for (let i = 0; i < 10; i++) all.push(await instance())
    const code = '123456'
    await all[0]!.writeJsonIf(all[0]!.userKey(email), { ...newUser(email), otp: all[0]!.newOtp(code) }, null)
    const verify = (m: (typeof all)[number], c: string) => m.verifyOtp({ method: 'POST', path: '', headers: {}, params: {}, query: {}, rawBody: JSON.stringify({ email, code: c }) })
    const refused = await Promise.all(all.map(m => verify(m, '000000')))
    expect(refused.every(r => r.statusCode === 401)).toBe(true)
    const user = (await all[0]!.readUser(email))!
    expect(user.otpAttempts).toMatchObject({ count: 3, lockedAt: expect.any(String) })
    expect(user.otp).toBeNull()
    expect((await verify(all[0]!, code)).statusCode).toBe(401)
  })

  it('criar não sobrescreve; gravar com leitura antiga é conflito', async () => {
    const m = await instance()
    await m.writeTextIf('b.md', 'um', null)
    await expect(m.writeTextIf('b.md', 'dois', null)).rejects.toThrow(m.ConflictError)
    const { etag } = (await m.readText('b.md'))!
    await m.writeTextIf('b.md', 'dois', etag)
    await expect(m.writeTextIf('b.md', 'três', etag)).rejects.toThrow(m.ConflictError)
    expect((await m.readText('b.md'))!.body).toBe('dois')
  })

  it('arquivo inexistente: undefined; nada mudou: null, sem gravar', async () => {
    const m = await instance()
    expect(await m.updateJson('c.json', () => true)).toBeUndefined()
    await m.writeJsonIf('c.json', { n: 1 }, null)
    expect(await m.updateJson<{ n: number }, void>('c.json', d => { d.n = 2; return m.NO_CHANGE })).toBeNull()
    expect(await m.readJson('c.json')).toEqual({ n: 1 })
  })

  it('caminho relativo é recusado', async () => {
    const m = await instance()
    for (const key of ['../x', '/x', 'a/../../x', '']) await expect(m.readText(key)).rejects.toThrow('Chave inválida')
  })
})

it.each([[412, 'ConflictError', 8], [409, 'ConflictError', 8], [404, 'Erro', 1], [503, 'Erro', 1]])('S3 respondendo sempre %i: %s depois de %i gravações', async (status, name, puts) => {
  vi.stubEnv('LOCAL_DATA_DIR', undefined); vi.stubEnv('DATA_BUCKET', 'teste')
  const m = await instance()
  s3.files.set('d.json', { body: '{}', etag: '"0"' })
  Object.assign(s3, { failWith: status, puts: 0 })
  await expect(m.updateJson('d.json', () => true)).rejects.toMatchObject({ name })
  expect(s3.puts).toBe(puts)
  s3.failWith = 0
  vi.unstubAllEnvs()
})
