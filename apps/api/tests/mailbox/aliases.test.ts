import { beforeAll, describe, expect, it } from 'vitest'
import { readJson, readText, writeTextIf } from '../../src/platform/lib/storage.ts'
import { call, createUser, login } from '../helpers.ts'

let token = ''
beforeAll(async () => { await createUser('eu@exemplo.com'); token = await login('eu@exemplo.com') })

const post = (body: object) => call('POST', '/api/aliases', { token, body })
const put = (address: string, body: object) => call('PUT', `/api/aliases/${encodeURIComponent(address)}`, { token, body })
const list = async () => (await call('GET', '/api/aliases', { token })).body

describe('inventário de aliases', () => {
  it('vazio no começo, com o domínio da configuração', async () => {
    expect(await list()).toEqual({ domain: 'nb.exemplo.com', aliases: [] })
  })

  it('cadastra em minúsculas e aceita o endereço inteiro', async () => {
    expect((await post({ address: ' Loja ', name: ' Loja Um ', description: 'teste' })).body.alias)
      .toMatchObject({ address: 'loja', name: 'Loja Um', description: 'teste', active: true, messages: 0 })
    expect((await post({ address: 'curso.online@NB.exemplo.com', name: 'Curso' })).body.alias.address).toBe('curso.online')
  })

  it('recusa endereço repetido, mesmo com outra caixa ou desativado', async () => {
    expect((await post({ address: 'LOJA', name: 'Outra' })).status).toBe(409)
    await put('loja', { active: false })
    const res = await post({ address: 'loja', name: 'Outra' })
    expect([res.status, res.body.message]).toEqual([409, 'Este endereço já está cadastrado como Loja Um, desativado.'])
  })

  it.each(['', 'a b', 'ação', 'a@outro.com', '.a', 'a.', 'a..b', 'a/b', '../a', 'x'.repeat(65), 5, null])('recusa endereço inválido: %j', async address => {
    expect((await post({ address, name: 'X' })).status).toBe(400)
  })

  it('nome é obrigatório e os textos têm limite', async () => {
    expect((await post({ address: 'novo', name: ' ' })).status).toBe(400)
    expect((await post({ address: 'novo', name: 'x'.repeat(81) })).status).toBe(400)
    expect((await post({ address: 'novo', name: 'x', description: 'x'.repeat(501) })).status).toBe(400)
  })

  it('edita, desativa e reativa sem mexer no resto; o endereço não muda', async () => {
    await put('loja', { name: 'Loja Nova', address: 'outro' })
    expect((await put('loja', { active: true })).body.alias).toMatchObject({ address: 'loja', name: 'Loja Nova', description: 'teste', active: true })
    expect((await put('loja', { active: 'sim' })).status).toBe(400)
    expect((await put('nada', { active: true })).status).toBe(404)
  })

  it('dois cadastros ao mesmo tempo: um entra, o outro é recusado, e nenhum se perde', async () => {
    const results = await Promise.all([post({ address: 'junto', name: 'A' }), post({ address: 'junto', name: 'B' }), post({ address: 'separado', name: 'C' })])
    expect(results.map(r => r.status).sort()).toEqual([201, 201, 409])
    expect((await list()).aliases.map((a: { address: string }) => a.address).sort()).toEqual(['curso.online', 'junto', 'loja', 'separado'])
  })

  it('URL: completa o https:// e só aceita endereço de site', async () => {
    const url = async (value: unknown) => { const r = await put('loja', { url: value }); return r.status === 200 ? r.body.alias.url : r.status }
    expect(await url('Loja.com.br')).toBe('https://loja.com.br')
    expect(await url(' http://loja.com.br/conta?a=1 ')).toBe('http://loja.com.br/conta?a=1')
    for (const bad of ['loja', 'javascript:alert(1)', 'data:text/html,x', 'ftp://loja.com.br', 'eu@loja.com.br', 'loja .com.br', `loja.com.br/${'x'.repeat(500)}`]) expect(await url(bad), bad).toBe(400)
    expect(await url('')).toBe('')
  })

  it('cadastro da versão 0.2.0, com serviço e observação, continua valendo', async () => {
    const old = { address: 'antigo', service: 'Loja Antiga', note: 'Cupom', active: true, createdAt: '2026-12-28T00:00:00.000Z' }
    const file = (await readText('config/aliases.json'))!
    await writeTextIf('config/aliases.json', JSON.stringify({ aliases: [old] }), file.etag)
    const converted = { address: 'antigo', name: 'Loja Antiga', url: '', description: 'Cupom', active: true, createdAt: old.createdAt }
    expect((await list()).aliases).toEqual([{ ...converted, messages: 0, unread: 0 }])
    await put('antigo', { url: 'loja.com.br' })
    expect(await readJson('config/aliases.json')).toEqual({ aliases: [{ ...converted, url: 'https://loja.com.br' }] })
  })
})
