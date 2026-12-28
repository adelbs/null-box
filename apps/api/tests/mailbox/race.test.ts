// Ordem forçada: o cadastro acontece inteiro entre o recebimento consultar o inventário e guardar a mensagem.
import { expect, it, vi } from 'vitest'
import { writeTextIf } from '../../src/platform/lib/storage.ts'

let beforeSave: (() => Promise<unknown>) | null = null
vi.mock('../../src/mailbox/messages.ts', async original => {
  const real = await original<typeof import('../../src/mailbox/messages.ts')>()
  return {
    ...real,
    saveMessage: async (...args: Parameters<typeof real.saveMessage>) => {
      const task = beforeSave
      beforeSave = null
      await task?.()
      return real.saveMessage(...args)
    },
  }
})
const { inbound, inboundKey } = await import('../../src/mailbox/inbound.ts')
const { adopt, listEntries } = await import('../../src/mailbox/messages.ts')
const { createAlias } = await import('../../src/mailbox/aliases.ts')

it('mensagem que chega no meio do cadastro vai para o inventário', async () => {
  await writeTextIf(inboundKey('ses-1'), 'Subject: Oi\n\nTexto', null)
  beforeSave = async () => { await createAlias({ address: 'loja', service: 'Loja' }); await adopt('loja') }
  await inbound({ Records: [{ ses: { mail: { messageId: 'ses-1', timestamp: new Date().toISOString() }, receipt: { recipients: ['loja@nb.exemplo.com'] } } }] })
  expect(await listEntries('registered', 'loja')).toHaveLength(1)
  expect(await listEntries('unregistered', 'loja')).toEqual([])
})
