// Inventário: qual alias é usado em qual serviço. Um arquivo só: a lista é pequena e o endereço precisa ser único.
import { ConflictError, NO_CHANGE, readJson, updateJson, writeJsonIf } from '../platform/lib/storage.ts'
import { HttpError } from '../platform/http.ts'

export interface Alias {
  /** O que vem antes do @, em minúsculas. É o identificador: não muda depois de criado. */
  address: string
  /** Só descritivo, para reconhecer o alias nas listas */
  name: string
  /** Site do serviço, ou vazio */
  url: string
  description: string
  active: boolean
  createdAt: string
}

interface AliasFile { aliases: Alias[] }

/** Até a versão 0.2.0 o cadastro tinha serviço e observação. A gravação seguinte já sai no formato atual. */
type StoredAlias = Alias & { service?: string; note?: string }
const current = ({ service, note, ...a }: StoredAlias): Alias =>
  ({ ...a, name: a.name ?? service ?? a.address, url: a.url ?? '', description: a.description ?? note ?? '' })

const KEY = 'config/aliases.json'
const VALID = /^[a-z0-9_](?:[a-z0-9._+-]{0,62}[a-z0-9_])?$/

/** O domínio que recebe os e-mails. Só em configuração: o repositório é público. */
export function mailDomain(): string {
  if (!process.env.MAIL_DOMAIN) throw new Error('MAIL_DOMAIN não configurado')
  return process.env.MAIL_DOMAIN.toLowerCase()
}

/** Aceita o endereço inteiro, desde que seja do nosso domínio */
export function parseAddress(input: unknown): string {
  const text = typeof input === 'string' ? input.trim().toLowerCase() : ''
  const address = text.endsWith(`@${mailDomain()}`) ? text.slice(0, -mailDomain().length - 1) : text
  if (!VALID.test(address) || address.includes('..')) {
    throw new HttpError(400, 'Endereço inválido. Use letras sem acento, números, ponto, hífen, + ou _, até 64 caracteres.')
  }
  return address
}

function parseText(input: unknown, label: string, max: number, required = false): string {
  const text = typeof input === 'string' ? input.trim() : ''
  if (required && !text) throw new HttpError(400, `Informe: ${label}.`)
  if (text.length > max) throw new HttpError(400, `Texto longo demais em ${label}: até ${max} caracteres.`)
  return text
}

/** Aceita sem o https://. Só endereço de site: o app mostra como link. */
function parseUrl(input: unknown): string {
  const text = parseText(input, 'URL', 500)
  if (!text) return ''
  const full = /^https?:\/\//i.test(text) ? text : `https://${text}`
  const url = URL.canParse(full) ? new URL(full) : null
  if (!url || /\s/.test(text) || !url.hostname.includes('.') || url.username || url.password) throw new HttpError(400, 'URL inválida. Use o endereço do site, como loja.com.br.')
  return url.pathname === '/' && !url.search && !url.hash ? url.origin : url.href
}

export const readAliases = async (): Promise<Alias[]> => ((await readJson<AliasFile>(KEY))?.aliases ?? []).map(current)

async function change<R>(mutate: (aliases: Alias[]) => R | typeof NO_CHANGE): Promise<R | null> {
  for (;;) {
    const result = await updateJson<AliasFile, R>(KEY, file => {
      file.aliases = file.aliases.map(current)
      return mutate(file.aliases)
    })
    if (result !== undefined) return result
    try { await writeJsonIf(KEY, { aliases: [] }, null) } catch (e) { if (!(e instanceof ConflictError)) throw e }
  }
}

export async function createAlias(input: { address?: unknown; name?: unknown; url?: unknown; description?: unknown }): Promise<Alias> {
  const alias: Alias = {
    address: parseAddress(input.address),
    name: parseText(input.name, 'nome', 80, true),
    url: parseUrl(input.url),
    description: parseText(input.description, 'descrição', 500),
    active: true,
    createdAt: new Date().toISOString(),
  }
  await change(aliases => {
    const existing = aliases.find(a => a.address === alias.address)
    if (existing) throw new HttpError(409, `Este endereço já está cadastrado como ${existing.name}${existing.active ? '' : ', desativado'}.`)
    aliases.push(alias)
    return true
  })
  return alias
}

/** Só muda o que vier. O endereço não muda: as mensagens e o cadastro no serviço dependem dele. */
export async function updateAlias(address: string, input: { name?: unknown; url?: unknown; description?: unknown; active?: unknown }): Promise<Alias> {
  const name = input.name === undefined ? undefined : parseText(input.name, 'nome', 80, true)
  const url = input.url === undefined ? undefined : parseUrl(input.url)
  const description = input.description === undefined ? undefined : parseText(input.description, 'descrição', 500)
  if (input.active !== undefined && typeof input.active !== 'boolean') throw new HttpError(400, 'Situação inválida')
  const active = input.active as boolean | undefined
  return (await change(aliases => {
    const alias = aliases.find(a => a.address === address)
    if (!alias) throw new HttpError(404, 'Alias não encontrado')
    if (name !== undefined) alias.name = name
    if (url !== undefined) alias.url = url
    if (description !== undefined) alias.description = description
    if (active !== undefined) alias.active = active
    return { ...alias }
  }))!
}

/** Tira do inventário. As mensagens são excluídas à parte: ver deleteAlias em handlers.ts. */
export async function removeAlias(address: string): Promise<void> {
  await change(aliases => {
    const at = aliases.findIndex(a => a.address === address)
    if (at < 0) throw new HttpError(404, 'Alias não encontrado')
    aliases.splice(at, 1)
    return true
  })
}
