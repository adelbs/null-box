import { json, parseBody, type ApiEvent } from '../platform/http.ts'
import { createAlias, mailDomain, readAliases, updateAlias, type Alias } from './aliases.ts'

/** O alias como a API devolve */
export interface AliasView extends Alias { messages: number }

const view = (alias: Alias): AliasView => ({ ...alias, messages: 0 })

export const listAliases = async () => json(200, { domain: mailDomain(), aliases: (await readAliases()).map(view) })

export const postAlias = async (e: ApiEvent) => json(201, { alias: view(await createAlias(parseBody(e))) })

export const putAlias = async (e: ApiEvent) => json(200, { alias: view(await updateAlias(e.params.address!, parseBody(e))) })
