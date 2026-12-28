import { beforeAll, describe, expect, it } from 'vitest'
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
    expect((await post({ address: ' Loja ', service: ' Loja Um ', note: 'teste' })).body.alias)
      .toMatchObject({ address: 'loja', service: 'Loja Um', note: 'teste', active: true, messages: 0 })
    expect((await post({ address: 'curso.online@NB.exemplo.com', service: 'Curso' })).body.alias.address).toBe('curso.online')
  })

  it('recusa endereço repetido, mesmo com outra caixa ou desativado', async () => {
    expect((await post({ address: 'LOJA', service: 'Outra' })).status).toBe(409)
    await put('loja', { active: false })
    const res = await post({ address: 'loja', service: 'Outra' })
    expect([res.status, res.body.message]).toEqual([409, 'Este endereço já está cadastrado para Loja Um, desativado.'])
  })

  it.each(['', 'a b', 'ação', 'a@outro.com', '.a', 'a.', 'a..b', 'a/b', '../a', 'x'.repeat(65), 5, null])('recusa endereço inválido: %j', async address => {
    expect((await post({ address, service: 'X' })).status).toBe(400)
  })

  it('serviço é obrigatório e os textos têm limite', async () => {
    expect((await post({ address: 'novo', service: ' ' })).status).toBe(400)
    expect((await post({ address: 'novo', service: 'x'.repeat(81) })).status).toBe(400)
    expect((await post({ address: 'novo', service: 'x', note: 'x'.repeat(501) })).status).toBe(400)
  })

  it('edita, desativa e reativa sem mexer no resto; o endereço não muda', async () => {
    await put('loja', { service: 'Loja Nova', address: 'outro' })
    expect((await put('loja', { active: true })).body.alias).toMatchObject({ address: 'loja', service: 'Loja Nova', note: 'teste', active: true })
    expect((await put('loja', { active: 'sim' })).status).toBe(400)
    expect((await put('nada', { active: true })).status).toBe(404)
  })

  it('dois cadastros ao mesmo tempo: um entra, o outro é recusado, e nenhum se perde', async () => {
    const results = await Promise.all([post({ address: 'junto', service: 'A' }), post({ address: 'junto', service: 'B' }), post({ address: 'separado', service: 'C' })])
    expect(results.map(r => r.status).sort()).toEqual([201, 201, 409])
    expect((await list()).aliases.map((a: { address: string }) => a.address).sort()).toEqual(['curso.online', 'junto', 'loja', 'separado'])
  })
})
