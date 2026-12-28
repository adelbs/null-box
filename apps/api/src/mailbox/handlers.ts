import { HttpError, json, parseBody, type ApiEvent } from '../platform/http.ts'
import { createAlias, mailDomain, readAliases, updateAlias, type Alias } from './aliases.ts'
import { deleteMessage, isMessageId, listEntries, markRead, readContent, readMessage, readMessages, type Entry, type Message } from './messages.ts'
import type { Body } from './mime.ts'

/** O alias como a API devolve */
export interface AliasView extends Alias { messages: number }
/** service vazio = fora do inventário */
export interface MessageView extends Message { service: string }
export interface MessagePage {
  messages: MessageView[]
  /** Cursor da próxima página; null = acabou */
  next: string | null
  total: number
}
export interface FullMessage { message: MessageView; body: Body }

const PAGE = 50

export async function listAliases() {
  const [aliases, entries] = await Promise.all([readAliases(), listEntries('registered')])
  const count = new Map<string, number>()
  for (const e of entries) count.set(e.address, (count.get(e.address) ?? 0) + 1)
  return json(200, { domain: mailDomain(), aliases: aliases.map((a): AliasView => ({ ...a, messages: count.get(a.address) ?? 0 })) })
}

const view = async (alias: Alias): Promise<AliasView> => ({ ...alias, messages: (await listEntries('registered', alias.address)).length })

export const postAlias = async (e: ApiEvent) => json(201, { alias: await view(await createAlias(parseBody(e))) })

export const putAlias = async (e: ApiEvent) => json(200, { alias: await view(await updateAlias(e.params.address!, parseBody(e))) })

const withService = (messages: Message[], aliases: Alias[]): MessageView[] =>
  messages.map(m => ({ ...m, service: aliases.find(a => a.address === m.address)?.service ?? '' }))

export async function listMessages(e: ApiEvent) {
  const { address, cursor } = e.query
  if (cursor && !isMessageId(cursor)) throw new HttpError(400, 'Página inválida')
  const [aliases, all] = await Promise.all([readAliases(), listEntries('registered', address || undefined)])
  const from = cursor ? all.filter(m => m.id < cursor) : all
  const page = from.slice(0, PAGE)
  const body: MessagePage = { messages: withService(await readMessages(page), aliases), next: from.length > PAGE ? page.at(-1)!.id : null, total: all.length }
  return json(200, body)
}

function entry(e: ApiEvent): Entry {
  const { box, address, id } = e.params as { box: string; address: string; id: string }
  if ((box !== 'registered' && box !== 'unregistered') || !isMessageId(id)) throw new HttpError(404, 'Mensagem não encontrada')
  return { box, address, id }
}

export async function getMessage(e: ApiEvent) {
  const at = entry(e)
  const [message, aliases] = await Promise.all([readMessage(at), readAliases()])
  const body = message && await readContent(at)
  if (!message || !body) throw new HttpError(404, 'Mensagem não encontrada. Ela pode ter sido excluída.')
  const full: FullMessage = { message: withService([message], aliases)[0]!, body }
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
