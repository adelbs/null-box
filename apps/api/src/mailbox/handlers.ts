import { HttpError, json, parseBody, type ApiEvent } from '../platform/http.ts'
import { createAlias, mailDomain, readAliases, removeAlias, updateAlias, type Alias } from './aliases.ts'
import { adopt, deleteAllMessages, deleteMessage, expiresAt, isMessageId, listEntries, receivedAt, markRead, readContent, readMessage, readMessages, type Box, type Entry, type ListedEntry, type Message } from './messages.ts'
import type { Body } from './mime.ts'

/** O alias como a API devolve */
export interface AliasView extends Alias { messages: number; unread: number }
/** Não lidas, para o menu */
export interface UnreadCount { registered: number; unregistered: number }
/** aliasName vazio = fora do inventário */
export interface MessageView extends Message { aliasName: string; /** Só fora do inventário: quando será excluída */ expiresAt: string | null }
export interface MessagePage {
  messages: MessageView[]
  /** Cursor da próxima página; null = acabou */
  next: string | null
  total: number
}
/** Mensagens fora do inventário, por endereço */
export interface UnregisteredGroup { address: string; messages: number; unread: number; lastId: string; lastAt: string; /** A mais antiga sai primeiro */ expiresAt: string; subject: string; from: Message['from'] }
export interface UnregisteredPage { groups: UnregisteredGroup[]; next: string | null; total: number }
export interface FullMessage { message: MessageView; body: Body }

const PAGE = 50

export async function listAliases() {
  const [aliases, entries] = await Promise.all([readAliases(), listEntries('registered')])
  const byAddress = groupByAddress(entries)
  return json(200, { domain: mailDomain(), aliases: aliases.map((a): AliasView => ({ ...a, ...counts(byAddress.get(a.address) ?? []) })) })
}

function groupByAddress(entries: ListedEntry[]): Map<string, ListedEntry[]> {
  const groups = new Map<string, ListedEntry[]>()
  for (const e of entries) {
    const group = groups.get(e.address)
    if (group) group.push(e)
    else groups.set(e.address, [e])
  }
  return groups
}
const unread = (entries: ListedEntry[]) => entries.filter(e => !e.read).length
const counts = (entries: ListedEntry[]) => ({ messages: entries.length, unread: unread(entries) })

const view = async (alias: Alias): Promise<AliasView> => ({ ...alias, ...counts(await listEntries('registered', alias.address)) })

/** O cadastro vem antes de levar as mensagens: o que chegar no meio já é guardado, ou levado, pelo recebimento */
export async function postAlias(e: ApiEvent) {
  const alias = await createAlias(parseBody(e))
  await adopt(alias.address)
  return json(201, { alias: await view(alias) })
}

export const putAlias = async (e: ApiEvent) => json(200, { alias: await view(await updateAlias(e.params.address!, parseBody(e))) })

/**
 * As mensagens saem antes do alias: se parar no meio, ele continua no inventário e dá para excluir de novo. A segunda
 * passada pega o que chegou nesse intervalo; o que vier depois vai para os não cadastrados.
 */
export async function deleteAlias(e: ApiEvent) {
  const address = e.params.address!
  if (!(await readAliases()).some(a => a.address === address)) throw new HttpError(404, 'Alias não encontrado')
  await deleteAllMessages(address)
  await removeAlias(address)
  await deleteAllMessages(address)
  return json(200, { ok: true })
}

const iso = (time: number) => new Date(time).toISOString()

const toView = (messages: Message[], aliases: Alias[], box: Box): MessageView[] => messages.map(m => ({
  ...m,
  aliasName: aliases.find(a => a.address === m.address)?.name ?? '',
  expiresAt: box === 'unregistered' ? iso(expiresAt(m.id)) : null,
}))

function parseBox(box: string | undefined): Box {
  if (box !== 'registered' && box !== 'unregistered') throw new HttpError(404, 'Mensagem não encontrada')
  return box
}

export async function listMessages(e: ApiEvent) {
  const { address, cursor } = e.query
  if (cursor && !isMessageId(cursor)) throw new HttpError(400, 'Página inválida')
  const box = parseBox(e.query.box ?? 'registered')
  const [aliases, all] = await Promise.all([readAliases(), listEntries(box, address || undefined)])
  const from = cursor ? all.filter(m => m.id < cursor) : all
  const page = from.slice(0, PAGE)
  const body: MessagePage = { messages: toView(await readMessages(page), aliases, box), next: from.length > PAGE ? page.at(-1)!.id : null, total: all.length }
  return json(200, body)
}

function entry(e: ApiEvent): Entry {
  const { address, id } = e.params as { address: string; id: string }
  if (!isMessageId(id)) throw new HttpError(404, 'Mensagem não encontrada')
  return { box: parseBox(e.params.box), address, id }
}

export async function getMessage(e: ApiEvent) {
  const at = entry(e)
  const [message, aliases] = await Promise.all([readMessage(at), readAliases()])
  const body = message && await readContent(at)
  if (!message || !body) throw new HttpError(404, 'Mensagem não encontrada. Ela pode ter sido excluída.')
  const full: FullMessage = { message: toView([message], aliases, at.box)[0]!, body }
  return json(200, full)
}

export async function readOne(e: ApiEvent) {
  if (!await markRead(entry(e))) throw new HttpError(404, 'Mensagem não encontrada')
  return json(200, { ok: true })
}

export async function removeMessage(e: ApiEvent) {
  await deleteMessage(entry(e))
  return json(200, { ok: true })
}

/** Entradas fora do inventário. Sobra de alias já cadastrado (cadastro interrompido no meio) é levada para ele aqui. */
async function unregisteredEntries(): Promise<ListedEntry[]> {
  const [aliases, all] = await Promise.all([readAliases(), listEntries('unregistered')])
  const known = new Set(aliases.map(a => a.address))
  const leftovers = new Set(all.filter(e => known.has(e.address)).map(e => e.address))
  for (const address of leftovers) await adopt(address)
  return all.filter(e => !known.has(e.address))
}

export async function countUnread() {
  const [registered, unregistered] = await Promise.all([listEntries('registered'), unregisteredEntries()])
  const body: UnreadCount = { registered: unread(registered), unregistered: unread(unregistered) }
  return json(200, body)
}

export async function listUnregistered(e: ApiEvent) {
  const { cursor } = e.query
  if (cursor && !isMessageId(cursor)) throw new HttpError(400, 'Página inválida')
  const all = await unregisteredEntries()
  // As entradas já vêm da mais nova para a mais antiga: a primeira de cada grupo é a última que chegou
  const groups = [...groupByAddress(all).values()].filter(g => !cursor || g[0]!.id < cursor)
  const page = groups.slice(0, PAGE)
  const latest = new Map((await readMessages(page.map(g => g[0]!))).map(m => [m.id, m]))
  const body: UnregisteredPage = {
    groups: page.map(g => {
      const last = g[0]!
      const { subject = '', from = { name: '', address: '' } } = latest.get(last.id) ?? {}
      return { address: last.address, ...counts(g), lastId: last.id, lastAt: iso(receivedAt(last.id)), expiresAt: iso(expiresAt(g.at(-1)!.id)), subject, from }
    }),
    next: groups.length > PAGE ? page.at(-1)![0]!.id : null,
    total: all.length,
  }
  return json(200, body)
}
