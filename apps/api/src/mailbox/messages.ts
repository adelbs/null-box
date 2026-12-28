// Mensagens guardadas. Cada uma tem dois arquivos com o mesmo nome: o resumo (.json), usado nas listas, e o original (.eml).
//   mail/{pasta}/{id}.json            raw/{pasta}/{id}.eml             de alias cadastrado: ficam até a pessoa excluir
//   expiring/mail/{pasta}/{id}.json   expiring/raw/{pasta}/{id}.eml    fora do inventário: o S3 apaga pelo prefixo
// A pasta é o endereço em base64url, porque o que vem antes do @ pode ter qualquer caractere. O id começa pela data de
// chegada: listar as chaves já dá ordem, quantidade e vencimento, sem abrir arquivo nenhum e sem índice para manter.
import { createHash } from 'node:crypto'
import { ConflictError, copyFile, deleteFile, listKeys, readBytes, readJson, updateJson, writeJsonIf } from '../platform/lib/storage.ts'
import { READ_LIMIT, readBody, type Body, type Header } from './mime.ts'

/** registered = de alias cadastrado; unregistered = fora do inventário, com prazo */
export type Box = 'registered' | 'unregistered'

export interface Message extends Header {
  id: string
  address: string
  receivedAt: string
  read: boolean
  /** Tamanho do original, em bytes */
  size: number
  /** O que o SES achou da mensagem */
  warning: 'virus' | 'spam' | null
}

export interface Entry { box: Box; address: string; id: string }

/** Igual à regra de expiração do bucket, em infra/base.yaml */
export const EXPIRES_DAYS = 7
const DAY = 24 * 60 * 60 * 1000

const root = (box: Box) => (box === 'registered' ? '' : 'expiring/')
const folder = (address: string) => Buffer.from(address).toString('base64url')
const summaryKey = (e: Entry) => `${root(e.box)}mail/${folder(e.address)}/${e.id}.json`
const rawKey = (e: Entry) => `${root(e.box)}raw/${folder(e.address)}/${e.id}.eml`

const ID = /^\d{17}-[0-9a-f]{20}$/
export const isMessageId = (id: string) => ID.test(id)

/** Sempre o mesmo para a mesma entrega: repetir o evento não duplica a mensagem */
export function messageId(sourceId: string, address: string, receivedAt: string): string {
  return `${receivedAt.replace(/\D/g, '')}-${createHash('sha256').update(`${sourceId}\n${address}`).digest('hex').slice(0, 20)}`
}

export function receivedAt(id: string): number {
  const [, y, mo, d, h, mi, s, ms] = id.match(/^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)(\d{3})/)!.map(Number)
  return Date.UTC(y!, mo! - 1, d!, h!, mi!, s!, ms!)
}
export const expiresAt = (id: string) => receivedAt(id) + EXPIRES_DAYS * DAY
// O S3 pode levar mais de um dia para apagar: o que venceu já não aparece
const alive = (e: Entry) => e.box === 'registered' || expiresAt(e.id) > Date.now()

/** Da mais nova para a mais antiga */
export async function listEntries(box: Box, address?: string): Promise<Entry[]> {
  const keys = await listKeys(`${root(box)}mail/${address === undefined ? '' : `${folder(address)}/`}`)
  return keys
    .map(key => {
      const [name = '', dir = ''] = key.split('/').reverse()
      return { box, address: Buffer.from(dir, 'base64url').toString(), id: name.replace(/\.json$/, '') }
    })
    .filter(e => isMessageId(e.id) && alive(e))
    .sort((a, b) => (a.id < b.id ? 1 : a.id > b.id ? -1 : 0))
}

/** Executa em grupos: em paralelo, sem abrir centenas de conexões */
export async function inBatches<T, R>(items: T[], task: (item: T) => Promise<R>, size = 25): Promise<R[]> {
  const out: R[] = []
  for (let i = 0; i < items.length; i += size) out.push(...await Promise.all(items.slice(i, i + size).map(task)))
  return out
}

export const readMessages = async (entries: Entry[]): Promise<Message[]> =>
  (await inBatches(entries, e => readJson<Message>(summaryKey(e)))).filter(m => m !== null)

export const readMessage = (e: Entry): Promise<Message | null> => (alive(e) ? readJson<Message>(summaryKey(e)) : Promise.resolve(null))

export async function readContent(e: Entry): Promise<Body | null> {
  const raw = await readBytes(rawKey(e), READ_LIMIT)
  return raw && readBody(raw.bytes)
}

/** O resumo vai por último: quando a mensagem aparece, já está completa. false = já existia. */
export async function saveMessage(box: Box, message: Message, originalKey: string): Promise<boolean> {
  const entry: Entry = { box, address: message.address, id: message.id }
  if (!await copyFile(originalKey, rawKey(entry))) return false
  try {
    await writeJsonIf(summaryKey(entry), message, null)
    return true
  } catch (e) {
    if (e instanceof ConflictError) return false
    throw e
  }
}

export const markRead = (e: Entry) => updateJson<Message, true>(summaryKey(e), m => { m.read = true; return true })

/** O original sai primeiro: se parar no meio, a mensagem ainda aparece e dá para excluir de novo */
export async function deleteMessage(e: Entry): Promise<void> {
  await deleteFile(rawKey(e))
  await deleteFile(summaryKey(e))
}

/**
 * Leva para o inventário o que chegou antes do cadastro. Pode ser repetida, e rodar ao mesmo tempo que outra: copia antes
 * de apagar, e o id é o mesmo nos dois lugares.
 */
export async function adopt(address: string): Promise<void> {
  await inBatches(await listEntries('unregistered', address), async from => {
    const message = await readMessage(from)
    if (!message) return
    await saveMessage('registered', message, rawKey(from))
    await deleteMessage(from)
  }, 10)
}
