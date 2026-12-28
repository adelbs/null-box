import { beforeAll, describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { listKeys, updateJson, writeTextIf } from '../../src/platform/lib/storage.ts'
import { inbound, inboundKey } from '../../src/mailbox/inbound.ts'
import { createAlias } from '../../src/mailbox/aliases.ts'
import type { MessageView } from '../../src/mailbox/handlers.ts'
import { call, createUser, login } from '../helpers.ts'

let token = ''
let n = 0
const send = async (address: string, at: string, raw = `Subject: ${at}\n\nTexto`) => {
  const messageId = `ses-${++n}`
  await writeTextIf(inboundKey(messageId), raw, null)
  await inbound({ Records: [{ ses: { mail: { messageId, timestamp: at }, receipt: { recipients: [`${address}@nb.exemplo.com`] } } }] })
}
const get = async (path: string) => (await call('GET', `/api${path}`, { token })).body
const list = (query: Record<string, string> = {}) => import('../../src/router.ts').then(async m => JSON.parse((await m.dispatch({
  method: 'GET', path: '/api/messages', query, headers: { authorization: `Bearer ${token}` }, rawBody: null })).body))
const path = (m: MessageView, box = 'registered') => `/messages/${box}/${encodeURIComponent(m.address)}/${m.id}`

beforeAll(async () => {
  await createUser('eu@exemplo.com')
  token = await login('eu@exemplo.com')
  await createAlias({ address: 'loja', name: 'Loja' })
  await createAlias({ address: 'curso', name: 'Curso' })
  for (let i = 0; i < 60; i++) await send(i % 3 ? 'loja' : 'curso', new Date(Date.UTC(2026, 0, 1, 0, i)).toISOString())
})

describe('mensagens', () => {
  it('todas, da mais nova para a mais antiga, com o nome do alias, em páginas sem repetir nem pular', async () => {
    const first = await list()
    expect([first.messages.length, first.total]).toEqual([50, 60])
    expect(first.messages[0]).toMatchObject({ subject: '2026-01-01T00:59:00.000Z', aliasName: 'Loja' })
    const second = await list({ cursor: first.next })
    expect([second.messages.length, second.next]).toEqual([10, null])
    const ids = [...first.messages, ...second.messages].map((m: MessageView) => m.id)
    expect(ids).toEqual([...new Set(ids)].sort().reverse())
  })

  it('de um alias, e a quantidade no inventário', async () => {
    const { messages, total } = await list({ address: 'curso' })
    expect(total).toBe(20)
    expect(new Set(messages.map((m: MessageView) => m.aliasName))).toEqual(new Set(['Curso']))
    expect((await get('/aliases')).aliases.map((a: { messages: number }) => a.messages)).toEqual([40, 20])
  })

  it('abre, marca como lida e exclui', async () => {
    await send('loja', '2026-02-01T00:00:00.000Z', readFileSync(join(import.meta.dirname, '../../samples/texto.eml'), 'utf-8'))
    const m = (await list()).messages[0]
    expect(m.read).toBe(false)
    expect(await get(path(m))).toMatchObject({ message: { subject: 'Aula de hoje', aliasName: 'Loja' }, body: { html: '', text: expect.stringContaining('às 19h') } })
    await call('POST', `/api${path(m)}/read`, { token })
    expect((await list()).messages[0]).toMatchObject({ id: m.id, read: true })
    expect((await call('DELETE', `/api${path(m)}`, { token })).status).toBe(200)
    expect((await call('GET', `/api${path(m)}`, { token })).status).toBe(404)
    expect((await call('POST', `/api${path(m)}/read`, { token })).status).toBe(404)
    expect((await call('DELETE', `/api${path(m)}`, { token })).status).toBe(200) // de novo: sem erro
    expect((await list()).total).toBe(60)
  })

  it('conta as não lidas por alias e no total, sem abrir as mensagens', async () => {
    const before = await get('/unread')
    const { messages } = await list({ address: 'curso' })
    for (const m of [messages[0], messages[0], messages[1]]) await call('POST', `/api${path(m)}/read`, { token }) // repetir não desconta de novo
    expect(await get('/unread')).toEqual({ registered: before.registered - 2, unregistered: 0 })
    expect((await get('/aliases')).aliases.find((x: { address: string }) => x.address === 'curso')).toMatchObject({ messages: 20, unread: 18 })
    await call('DELETE', `/api${path(messages[0])}`, { token }) // excluir uma lida não muda a contagem
    expect((await get('/aliases')).aliases.find((x: { address: string }) => x.address === 'curso')).toMatchObject({ messages: 19, unread: 18 })
    expect((await get('/unread')).registered).toBe(before.registered - 2)
  })

  it('lida na versão 0.2.1, com a marca no resumo, passa a contar como lida', async () => {
    const m = (await list({ address: 'loja' })).messages[5]
    const before = (await get('/unread')).registered
    const key = (await listKeys('mail/')).find(k => k.endsWith(`${m.id}.json`))!
    await updateJson<{ read: boolean }, true>(key, x => { x.read = true; return true })
    expect((await list({ address: 'loja' })).messages[5].read).toBe(true)
    expect((await get('/unread')).registered).toBe(before - 1)
  })

  it('caminho inventado não alcança outros arquivos', async () => {
    for (const p of ['/messages/config/loja/x', '/messages/registered/loja/..%2F..%2Fconfig%2Faliases', '/messages/registered/loja/20260101000000000-zz']) {
      expect((await call('GET', `/api${p}`, { token })).status).toBe(404)
      expect((await call('DELETE', `/api${p}`, { token })).status).toBe(404)
    }
    expect((await get('/aliases')).aliases).toHaveLength(2)
  })
})
