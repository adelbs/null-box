// Recebimento: o SES grava o original em inbound/ e chama esta função, que separa pelo inventário.
// No log, só o identificador do SES e o resultado: nunca remetente, destinatário, assunto ou conteúdo.
import { deleteFile, readBytes } from '../platform/lib/storage.ts'
import { mailDomain, readAliases } from './aliases.ts'
import { READ_LIMIT, readHeader } from './mime.ts'
import { adopt, messageId, saveMessage, type Message } from './messages.ts'

interface Verdict { status?: string }
/** A parte usada do evento do SES (ação Lambda da regra de recebimento) */
export interface SesEvent {
  Records: {
    ses: {
      mail: { messageId: string; timestamp: string }
      /** recipients: o envelope da entrega, só com os endereços que casaram com a regra */
      receipt: { recipients: string[]; spamVerdict?: Verdict; virusVerdict?: Verdict }
    }
  }[]
}

export const inboundKey = (sesId: string) => `inbound/${sesId}`

/** O que vem antes do @, sem repetir. O cabeçalho To não serve: falta em cópia oculta e pode ser falso. */
function ourAddresses(recipients: string[]): string[] {
  const suffix = `@${mailDomain()}`
  return [...new Set(recipients.map(r => r.toLowerCase()).filter(r => r.endsWith(suffix)).map(r => r.slice(0, -suffix.length)))]
}

export async function receive({ mail, receipt }: SesEvent['Records'][number]['ses']): Promise<void> {
  if (!/^[\w-]+$/.test(mail.messageId)) throw new Error('Identificador inválido no evento do SES')
  const key = inboundKey(mail.messageId)
  const original = await readBytes(key, READ_LIMIT)
  // Evento repetido depois de concluído, ou o SES não gravou o original
  if (!original) return console.warn('[recebimento] sem original:', mail.messageId)

  const header = await readHeader(original.bytes)
  const receivedAt = new Date(mail.timestamp).toISOString()
  const warning: Message['warning'] = receipt.virusVerdict?.status === 'FAIL' ? 'virus' : receipt.spamVerdict?.status === 'FAIL' ? 'spam' : null
  const aliases = await readAliases()
  const count = { registered: 0, unregistered: 0, discarded: 0 }

  for (const address of ourAddresses(receipt.recipients)) {
    const alias = aliases.find(a => a.address === address)
    if (alias && !alias.active) { count.discarded++; continue }
    const box = alias ? 'registered' : 'unregistered'
    await saveMessage(box, { id: messageId(mail.messageId, address, receivedAt), address, receivedAt, read: false, size: original.size, warning, ...header }, key)
    count[box]++
    // O alias pode ter sido cadastrado enquanto esta mensagem era guardada
    if (!alias && (await readAliases()).some(a => a.address === address)) await adopt(address)
  }
  await deleteFile(key)
  console.log('[recebimento]', mail.messageId, JSON.stringify({ ...count, unreadable: header.unreadable }))
}

/** Entrada da Lambda. Em erro, o original continua em inbound/ e a AWS repete o evento. */
export async function inbound(event: SesEvent): Promise<void> {
  for (const { ses } of event.Records) await receive(ses)
}
