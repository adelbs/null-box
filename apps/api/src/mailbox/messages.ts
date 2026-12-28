// Mensagens guardadas. Cada uma tem dois arquivos com o mesmo nome: o resumo (.json), usado nas listas, e o original (.eml).
//   mail/{pasta}/{id}.json            raw/{pasta}/{id}.eml             de alias cadastrado: ficam até a pessoa excluir
//   expiring/mail/{pasta}/{id}.json   expiring/raw/{pasta}/{id}.eml    fora do inventário: o S3 apaga pelo prefixo
// Ao lado do resumo, {id}.read, vazio, marca a mensagem como lida: contar as não lidas também não abre arquivo.
// A pasta é o endereço em base64url, porque o que vem antes do @ pode ter qualquer caractere. O id começa pela data de
// chegada: listar as chaves já dá ordem, quantidade e vencimento, sem abrir arquivo nenhum e sem índice para manter.
import { createHash } from 'node:crypto'
import { ConflictError, copyFile, deleteFile, listKeys, readBytes, readJson, readText, writeJsonIf, writeTextIf } from '../platform/lib/storage.ts'
import { READ_LIMIT, readBody, type Body, type Header } from './mime.ts'

/** registered = de alias cadastrado; unregistered = fora do inventário, com prazo */
export type Box = 'registered' | 'unregistered'

export interface Message extends Header {
  id: string
  address: string
  receivedAt: string
  /** Vale o arquivo .read. O resumo só tem true em mensagem lida até a versão 0.2.1. */
  read: boolean
  /** Tamanho do original, em bytes */
  size: number
  /** O que o SES achou da mensagem */
  warning: 'virus' | 'spam' | null
}

export interface Entry { box: Box; address: string; id: string }
export interface ListedEntry extends Entry { read: boolean }

/** Igual à regra de expiração do bucket, em infra/base.yaml */
export const EXPIRES_DAYS = 7
const DAY = 24 * 60 * 60 * 1000

const root = (box: Box) => (box === 'registered' ? '' : 'expiring/')
const folder = (address: string) => Buffer.from(address).toString('base64url')
const summaryKey = (e: Entry) => `${root(e.box)}mail/${folder(e.address)}/${e.id}.json`
const readKey = (e: Entry) => summaryKey(e).replace(/json$/, 'read')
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
export async function listEntries(box: Box, address?: string): Promise<ListedEntry[]> {
  const keys = await listKeys(`${root(box)}mail/${address === undefined ? '' : `${folder(address)}/`}`)
  const read = new Set(keys.filter(k => k.endsWith('.read')))
  return keys
    .filter(key => key.endsWith('.json'))
    .map(key => {
      const [name = '', dir = ''] = key.split('/').reverse()
      return { box, address: Buffer.from(dir, 'base64url').toString(), id: name.replace(/\.json$/, ''), read: read.has(key.replace(/json$/, 'read')) }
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

async function withRead(e: Entry, message: Message | null, read: boolean): Promise<Message | null> {
  if (!message || read === message.read) return message
  if (message.read) await writeReadMark(e) // lida até a versão 0.2.1: passa a contar como lida
  return { ...message, read: true }
}

export const readMessages = async (entries: ListedEntry[]): Promise<Message[]> =>
  (await inBatches(entries, async e => withRead(e, await readJson<Message>(summaryKey(e)), e.read))).filter(m => m !== null)

export async function readMessage(e: Entry): Promise<Message | null> {
  if (!alive(e)) return null
  const [message, mark] = await Promise.all([readJson<Message>(summaryKey(e)), readText(readKey(e))])
  return withRead(e, message, mark !== null)
}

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

async function writeReadMark(e: Entry): Promise<void> {
  try { await writeTextIf(readKey(e), '', null) } catch (error) { if (!(error instanceof ConflictError)) throw error } // já estava lida
}

/** false = a mensagem não existe */
export async function markRead(e: Entry): Promise<boolean> {
  if (!await readMessage(e)) return false
  await writeReadMark(e)
  return true
}

/** O original sai primeiro: se parar no meio, a mensagem ainda aparece e dá para excluir de novo */
export async function deleteMessage(e: Entry): Promise<void> {
  await deleteFile(rawKey(e))
  await deleteFile(summaryKey(e))
  await deleteFile(readKey(e))
}

/** Todas as mensagens de um alias cadastrado, pelas chaves: não sobra original nem marca de leitura sem resumo */
export async function deleteAllMessages(address: string): Promise<void> {
  // Os originais primeiro, como em deleteMessage
  for (const kind of ['raw', 'mail']) await inBatches(await listKeys(`${kind}/${folder(address)}/`), deleteFile, 50)
}

/**
 * Leva para o inventário o que chegou antes do cadastro. Pode ser repetida, e rodar ao mesmo tempo que outra: copia antes
 * de apagar, e o id é o mesmo nos dois lugares.
 */
export async function adopt(address: string): Promise<void> {
  await inBatches(await listEntries('unregistered', address), async from => {
    const message = await readMessage(from)
    if (!message) return
    if (message.read) await writeReadMark({ ...from, box: 'registered' })
    await saveMessage('registered', message, rawKey(from))
    await deleteMessage(from)
  }, 10)
}
