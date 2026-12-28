// Ordem forçada: o cadastro acontece inteiro entre o recebimento consultar o inventário e guardar a mensagem.
import { expect, it, vi } from 'vitest'
import { listKeys, writeTextIf } from '../../src/platform/lib/storage.ts'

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
const { adopt, deleteAllMessages, listEntries } = await import('../../src/mailbox/messages.ts')
const { createAlias, removeAlias } = await import('../../src/mailbox/aliases.ts')

const arrive = (messageId: string) => inbound({ Records: [{ ses: { mail: { messageId, timestamp: new Date().toISOString() }, receipt: { recipients: ['loja@nb.exemplo.com'] } } }] })

it('mensagem que chega no meio do cadastro vai para o inventário', async () => {
  await writeTextIf(inboundKey('ses-1'), 'Subject: Oi\n\nTexto', null)
  beforeSave = async () => { await createAlias({ address: 'loja', name: 'Loja' }); await adopt('loja') }
  await arrive('ses-1')
  expect(await listEntries('registered', 'loja')).toHaveLength(1)
  expect(await listEntries('unregistered', 'loja')).toEqual([])
})

it('mensagem que chega no meio da exclusão do alias vai para os não cadastrados', async () => {
  await writeTextIf(inboundKey('ses-2'), 'Subject: Oi\n\nTexto', null)
  beforeSave = async () => { await removeAlias('loja'); await deleteAllMessages('loja') } // o alias vem do teste anterior
  await arrive('ses-2')
  expect(await listEntries('registered', 'loja')).toEqual([])
  expect(await listEntries('unregistered', 'loja')).toHaveLength(1)
  expect(await listKeys('raw/')).toEqual([])
})
