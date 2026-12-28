// O inventário em memória, usado por várias telas. Some ao sair da conta.
import { create } from 'zustand'
import type { AliasView } from '@api/mailbox/handlers.ts'
import { api } from '@/platform/lib/api'
import { useAuthStore } from '@/platform/store/auth'

export type Alias = AliasView

interface AliasState {
  domain: string
  aliases: Alias[] | null
  error: string
  search: string
  load(): Promise<void>
  save(alias: Alias): void
  remove(address: string): void
  setSearch(search: string): void
}

const empty = { domain: '', aliases: null, error: '', search: '' }

export const useAliasStore = create<AliasState>((set, get) => ({
  ...empty,
  async load() {
    const { token } = useAuthStore.getState()
    try {
      const { domain, aliases } = await api.get<{ domain: string; aliases: Alias[] }>('/aliases')
      if (useAuthStore.getState().token === token) set({ domain, aliases, error: '' })
    } catch (e) { set({ error: (e as Error).message }) }
  },
  /** Aplica na hora o que a API devolveu */
  save(alias) {
    const others = (get().aliases ?? []).filter(a => a.address !== alias.address)
    set({ aliases: [...others, alias] })
  },
  remove: address => set({ aliases: get().aliases?.filter(a => a.address !== address) ?? null }),
  setSearch: search => set({ search }),
}))

useAuthStore.subscribe((now, before) => { if (now.token !== before.token && !now.token) useAliasStore.setState(empty) })

const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** Ativos primeiro, em ordem alfabética do nome. A busca ignora acentos. */
export function sortAliases(aliases: Alias[], search = ''): Alias[] {
  const term = plain(search.trim())
  return aliases
    .filter(a => !term || plain(`${a.name} ${a.address} ${a.url} ${a.description}`).includes(term))
    .sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name, 'pt-BR') || a.address.localeCompare(b.address))
}
