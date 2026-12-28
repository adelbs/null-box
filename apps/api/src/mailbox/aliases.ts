// Inventário: qual alias é usado em qual serviço. Um arquivo só: a lista é pequena e o endereço precisa ser único.
import { ConflictError, NO_CHANGE, readJson, updateJson, writeJsonIf } from '../platform/lib/storage.ts'
import { HttpError } from '../platform/http.ts'

export interface Alias {
  /** O que vem antes do @, em minúsculas. É o identificador: não muda depois de criado. */
  address: string
  service: string
  note: string
  active: boolean
  createdAt: string
}

interface AliasFile { aliases: Alias[] }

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

export const readAliases = async (): Promise<Alias[]> => (await readJson<AliasFile>(KEY))?.aliases ?? []

async function change<R>(mutate: (aliases: Alias[]) => R | typeof NO_CHANGE): Promise<R | null> {
  for (;;) {
    const result = await updateJson<AliasFile, R>(KEY, file => mutate(file.aliases))
    if (result !== undefined) return result
    try { await writeJsonIf(KEY, { aliases: [] }, null) } catch (e) { if (!(e instanceof ConflictError)) throw e }
  }
}

export async function createAlias(input: { address?: unknown; service?: unknown; note?: unknown }): Promise<Alias> {
  const alias: Alias = {
    address: parseAddress(input.address),
    service: parseText(input.service, 'serviço', 80, true),
    note: parseText(input.note, 'observação', 500),
    active: true,
    createdAt: new Date().toISOString(),
  }
  await change(aliases => {
    const existing = aliases.find(a => a.address === alias.address)
    if (existing) throw new HttpError(409, `Este endereço já está cadastrado para ${existing.service}${existing.active ? '' : ', desativado'}.`)
    aliases.push(alias)
    return true
  })
  return alias
}

/** Só muda o que vier. O endereço não muda: as mensagens e o cadastro no serviço dependem dele. */
export async function updateAlias(address: string, input: { service?: unknown; note?: unknown; active?: unknown }): Promise<Alias> {
  const service = input.service === undefined ? undefined : parseText(input.service, 'serviço', 80, true)
  const note = input.note === undefined ? undefined : parseText(input.note, 'observação', 500)
  if (input.active !== undefined && typeof input.active !== 'boolean') throw new HttpError(400, 'Situação inválida')
  const active = input.active as boolean | undefined
  return (await change(aliases => {
    const alias = aliases.find(a => a.address === address)
    if (!alias) throw new HttpError(404, 'Alias não encontrado')
    if (service !== undefined) alias.service = service
    if (note !== undefined) alias.note = note
    if (active !== undefined) alias.active = active
    return { ...alias }
  }))!
}
