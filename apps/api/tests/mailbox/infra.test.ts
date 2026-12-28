// O que precisa estar igual no código e na infraestrutura.
import { expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { EXPIRES_DAYS } from '../../src/mailbox/messages.ts'
import { inboundKey } from '../../src/mailbox/inbound.ts'

const file = (name: string) => readFileSync(join(import.meta.dirname, '../../../../infra', name), 'utf-8')

it('o bucket apaga os não cadastrados no mesmo prazo do app', () => {
  expect(file('base.yaml').match(/Prefix: expiring\/\n\s+ExpirationInDays: (\d+)/)?.[1]).toBe(String(EXPIRES_DAYS))
})

it('o SES grava onde o recebimento procura', () => {
  expect(file('template.yaml').match(/ObjectKeyPrefix: (\S+)/)?.[1]).toBe(inboundKey(''))
})

it.each(['iam-deploy-policy.json', 'iam-deploy-policy-email.json'])('%s cabe no limite da AWS, já com a conta e a zona', name => {
  const text = file(name).replaceAll('CONTA', '123456789012').replaceAll('ZONA', 'Z0123456789ABCDEFGHIJ')
  expect(JSON.stringify(JSON.parse(text)).length).toBeLessThanOrEqual(6144)
})
