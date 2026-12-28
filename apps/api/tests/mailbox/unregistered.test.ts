import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { rmSync } from 'node:fs'
import { join } from 'node:path'
import { copyFile, listKeys, writeTextIf } from '../../src/platform/lib/storage.ts'
import { inbound, inboundKey } from '../../src/mailbox/inbound.ts'
import { createAlias, updateAlias } from '../../src/mailbox/aliases.ts'
import { listEntries } from '../../src/mailbox/messages.ts'
import { call, createUser, login } from '../helpers.ts'

const DAY = 86_400_000
let token = ''
let n = 0
async function send(address: string, daysAgo = 0) {
  const messageId = `ses-${++n}`
  await writeTextIf(inboundKey(messageId), `Subject: ${messageId}\n\nTexto`, null)
  await inbound({ Records: [{ ses: { mail: { messageId, timestamp: new Date(Date.now() - daysAgo * DAY).toISOString() }, receipt: { recipients: [`${address}@nb.exemplo.com`] } } }] })
}
const get = async (path: string, query: Record<string, string> = {}) => {
  const { dispatch } = await import('../../src/router.ts')
  return JSON.parse((await dispatch({ method: 'GET', path: `/api${path}`, query, headers: { authorization: `Bearer ${token}` }, rawBody: null })).body)
}
const register = (address: string) => call('POST', '/api/aliases', { token, body: { address, name: 'Serviço' } })
const total = async () => (await get('/unregistered')).total

beforeAll(async () => { await createUser('eu@exemplo.com'); token = await login('eu@exemplo.com') })
beforeEach(() => { for (const dir of ['mail', 'raw', 'expiring', 'config/aliases.json']) rmSync(join(process.env.LOCAL_DATA_DIR!, dir), { recursive: true, force: true }) })

describe('não cadastrados', () => {
  it('agrupa por endereço, com a última mensagem e o vencimento da mais antiga', async () => {
    await send('a', 3)
    await send('b', 1)
    await send('a', 0)
    const { groups, total: all, next } = await get('/unregistered')
    expect([all, next]).toEqual([3, null])
    expect(groups).toMatchObject([{ address: 'a', messages: 2, unread: 2, subject: `ses-${n}` }, { address: 'b', messages: 1 }])
    expect((Date.parse(groups[0].expiresAt) - Date.now()) / DAY).toBeCloseTo(4, 2)
    expect((await get('/messages')).total).toBe(0)
    const messages = (await get('/messages', { box: 'unregistered', address: 'a' })).messages
    expect(messages).toHaveLength(2)
    expect((Date.parse(messages[0].expiresAt) - Date.now()) / DAY).toBeCloseTo(7, 2)
  })

  it('vencida não aparece, não abre e não vai para o inventário', async () => {
    await send('a', 7.01)
    await send('a', 6.99)
    const old = (await listKeys('expiring/mail/')).map(k => k.split('/').at(-1)!.replace('.json', '')).sort()[0]
    expect(await total()).toBe(1)
    expect((await call('GET', `/api/messages/unregistered/a/${old}`, { token })).status).toBe(404)
    await register('a')
    expect((await get('/messages')).total).toBe(1)
  })

  it('cadastrar leva todas, com conteúdo, e tira o prazo', async () => {
    for (let i = 0; i < 40; i++) await send('loja', i / 10)
    await send('outro')
    const before = (await listEntries('unregistered', 'loja')).map(e => e.id)
    expect((await register('Loja')).body.alias.messages).toBe(40)
    const after = (await listEntries('registered')).map(e => e.id)
    expect(after).toEqual(before)
    expect(await total()).toBe(1)
    expect((await get(`/messages/registered/loja/${after[0]}`))).toMatchObject({ message: { aliasName: 'Serviço', expiresAt: null }, body: { text: expect.stringContaining('Texto') } })
    expect(await listKeys('expiring/raw/')).toHaveLength(1)
  })

  it('chegando durante o cadastro, nada se perde, duplica ou fica para trás', async () => {
    for (let round = 0; round < 25; round++) {
      const address = `r${round}`
      await send(address)
      const arrivals = Array.from({ length: 6 }, async (_, i) => { for (let k = 0; k < i * 3; k++) await null; await send(address) })
      await Promise.all([...arrivals, register(address)])
      expect(await listEntries('unregistered', address), address).toEqual([])
      expect(await listEntries('registered', address), address).toHaveLength(7)
    }
  })

  it('cadastro interrompido no meio: o resto é levado na próxima consulta, sem duplicar', async () => {
    await send('loja')
    await send('loja')
    const [json, raw] = [await listKeys('expiring/mail/'), await listKeys('expiring/raw/')]
    await createAlias({ address: 'loja', name: 'Loja' }) // cadastrou e parou, com uma das mensagens já copiada
    await copyFile(raw[0]!, raw[0]!.replace('expiring/', ''))
    await copyFile(json[0]!, json[0]!.replace('expiring/', ''))
    expect(await total()).toBe(0)
    expect(await listEntries('registered', 'loja')).toHaveLength(2)
    expect(await listKeys('expiring/')).toEqual([])
  })

  it('desativado não vai para a área: é descartado', async () => {
    await createAlias({ address: 'velho', name: 'Velho' })
    await updateAlias('velho', { active: false })
    await send('velho')
    expect(await total()).toBe(0)
  })

  it('centenas de endereços, em páginas sem repetir', async () => {
    for (let i = 0; i < 230; i++) await send(`spam${i}`, i / 100)
    const seen: string[] = []
    let cursor: string | null = null
    do {
      const page: { groups: { address: string }[]; next: string | null; total: number } = await get('/unregistered', cursor ? { cursor } : {})
      expect(page.total).toBe(230)
      seen.push(...page.groups.map(g => g.address))
      cursor = page.next
    } while (cursor)
    expect(seen).toEqual(Array.from({ length: 230 }, (_, i) => `spam${i}`))
  })

  it('lida fora do inventário continua lida depois do cadastro', async () => {
    await send('a')
    await send('a')
    await send('b')
    const [first] = (await get('/messages', { box: 'unregistered', address: 'a' })).messages
    await call('POST', `/api/messages/unregistered/a/${first.id}/read`, { token })
    expect(await get('/unread')).toEqual({ registered: 0, unregistered: 2 })
    expect((await get('/unregistered')).groups.find((g: { address: string }) => g.address === 'a').unread).toBe(1)
    expect((await register('a')).body.alias).toMatchObject({ messages: 2, unread: 1 })
    expect(await get('/unread')).toEqual({ registered: 1, unregistered: 1 })
    expect((await get('/messages')).messages.find((m: { id: string }) => m.id === first.id).read).toBe(true)
    expect(await listKeys('expiring/')).toHaveLength(2) // só os dois arquivos de b
  })

  it('excluir o alias apaga tudo dele, só dele, e o que chega depois vai para os não cadastrados', async () => {
    await register('loja')
    await register('loja2')
    for (let i = 0; i < 60; i++) await send('loja', i / 10)
    await send('loja2')
    const { id } = (await get('/messages', { address: 'loja' })).messages[0]
    await call('POST', `/api/messages/registered/loja/${id}/read`, { token })

    expect((await call('DELETE', '/api/aliases/loja', { token })).status).toBe(200)
    expect((await get('/aliases')).aliases).toMatchObject([{ address: 'loja2', messages: 1 }])
    expect((await get('/messages')).total).toBe(1)
    expect([...await listKeys('mail/'), ...await listKeys('raw/')]).toHaveLength(2)
    expect((await call('GET', `/api/messages/registered/loja/${id}`, { token })).status).toBe(404)
    expect((await call('DELETE', '/api/aliases/loja', { token })).status).toBe(404)

    await send('loja')
    expect((await get('/unregistered')).groups).toMatchObject([{ address: 'loja', messages: 1 }])
    expect((await register('loja')).body.alias).toMatchObject({ messages: 1, unread: 1 }) // cadastrar de novo não traz as antigas
  })

  it('excluir alias desativado: o que era descartado passa a ir para os não cadastrados', async () => {
    await createAlias({ address: 'velho', name: 'Velho' })
    await updateAlias('velho', { active: false })
    await call('DELETE', '/api/aliases/velho', { token })
    await send('velho')
    expect(await total()).toBe(1)
  })
})
