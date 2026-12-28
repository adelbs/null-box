import assert from 'node:assert/strict'
import test from 'node:test'
import { newSeed, suggestAddress } from '../apps/web/src/mailbox/suggestAddress.ts'

const VALID = /^[a-z0-9]{3,64}$/ // mais restrito que a API

test('lembra o nome, sem acentos nem palavras de ligação', () => {
  assert.equal(suggestAddress('Loja de tênis', 28, []), 'lojatenis38')
  assert.equal(suggestAddress('  AÇAÍ & Cia. ', 28, []), 'acaicia38')
  assert.equal(suggestAddress('de', 28, []), 'de38')
})

test('o número não muda enquanto o nome é digitado', () => {
  const seed = newSeed()
  const name = 'Curso de inglês'
  const numbers = [...name].map((_, i) => suggestAddress(name.slice(0, i + 1), seed, []).slice(-2))
  assert.equal(new Set(numbers).size, 1)
})

test('não repete endereço cadastrado, nem com todos os números de dois dígitos em uso', () => {
  assert.equal(suggestAddress('Loja', 28, ['loja38']), 'loja39')
  assert.equal(suggestAddress('Loja', 89, ['loja99']), 'loja10')
  const all = Array.from({ length: 90 }, (_, i) => `loja${10 + i}`)
  assert.equal(suggestAddress('Loja', 28, all), 'loja100')
})

test('nome longo, só com símbolos ou em outro alfabeto dá endereço válido', () => {
  for (const name of ['x'.repeat(80), '!!! ???', '🙂', '日本語', '', '123', 'a', 'Ação — «Loja» 100%']) {
    for (const seed of [0, 1, 89, 2 ** 32 - 1, newSeed()]) assert.match(suggestAddress(name, seed, []), VALID, `${name} ${seed}`)
  }
  assert.equal(suggestAddress('🙂', 7, []), suggestAddress('!!!', 7, []))
})
