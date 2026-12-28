// Mensagens fora do inventário: a contagem do menu e a lista por endereço. Some ao sair da conta.
import { create } from 'zustand'
import type { UnregisteredGroup, UnregisteredPage } from '@api/mailbox/handlers.ts'
import { api } from '@/platform/lib/api'
import { useAuthStore } from '@/platform/store/auth'

interface UnregisteredState {
  total: number
  groups: UnregisteredGroup[] | null
  next: string | null
  error: string
  count(): Promise<void>
  refresh(): Promise<void>
  more(): Promise<void>
}

const empty = { total: 0, groups: null, next: null, error: '' }

export const useUnregisteredStore = create<UnregisteredState>((set, get) => {
  async function load(cursor: string | null) {
    const { token } = useAuthStore.getState()
    try {
      const page = await api.get<UnregisteredPage>(`/unregistered${cursor ? `?cursor=${cursor}` : ''}`)
      if (useAuthStore.getState().token !== token) return
      const old = get().groups ?? []
      const fresh = new Set(page.groups.map(g => g.address))
      const kept = old.filter(g => !fresh.has(g.address) && (cursor ? g.lastId >= cursor : !!page.next && g.lastId < page.next))
      set({
        groups: cursor ? [...kept, ...page.groups] : [...page.groups, ...kept],
        next: !cursor && kept.length ? get().next : page.next,
        total: page.total,
        error: '',
      })
    } catch (e) { set({ error: (e as Error).message }) }
  }
  return {
    ...empty,
    async count() {
      const { token } = useAuthStore.getState()
      try {
        const { total } = await api.get<{ total: number }>('/unregistered/count')
        if (useAuthStore.getState().token === token) set({ total })
      } catch { /* o menu segue com o último número */ }
    },
    refresh: () => load(null),
    more: async () => { const { next } = get(); if (next) await load(next) },
  }
})

useAuthStore.subscribe((now, before) => { if (now.token !== before.token && !now.token) useUnregisteredStore.setState(empty) })
