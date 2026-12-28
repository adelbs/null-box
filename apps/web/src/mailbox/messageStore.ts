// Listas de mensagens em memória: ao voltar de uma mensagem, a lista e a posição estão lá na hora. Some ao sair da conta.
import { create } from 'zustand'
import type { FullMessage, MessagePage, MessageView } from '@api/mailbox/handlers.ts'
import { api } from '@/platform/lib/api'
import { useAuthStore } from '@/platform/store/auth'

export type { FullMessage }
export type Message = MessageView
export interface MessageList { messages: Message[]; next: string | null; total: number }

interface MessageState {
  /** Por consulta: '' = todos os aliases */
  lists: Record<string, MessageList>
  errors: Record<string, string>
  /** Busca o começo da lista e mantém as páginas já abertas */
  refresh(query: string): Promise<void>
  more(query: string): Promise<void>
  setRead(id: string): void
  remove(id: string): void
  /** Alias excluído: as mensagens dele saem de todas as listas */
  removeAlias(address: string): void
}

const path = (query: string, cursor?: string | null) => {
  const params = new URLSearchParams(query)
  if (cursor) params.set('cursor', cursor)
  return `/messages?${params}`
}

export const useMessageStore = create<MessageState>((set, get) => {
  const put = (query: string, list: MessageList) => set(s => ({ lists: { ...s.lists, [query]: list }, errors: { ...s.errors, [query]: '' } }))
  const edit = (change: (list: MessageList) => MessageList) =>
    set(s => ({ lists: Object.fromEntries(Object.entries(s.lists).map(([q, l]) => [q, change(l)])) }))
  async function load(query: string, cursor: string | null, merge: (page: MessagePage) => MessageList) {
    const { token } = useAuthStore.getState()
    try {
      const page = await api.get<MessagePage>(path(query, cursor))
      if (useAuthStore.getState().token === token) put(query, merge(page))
    } catch (e) { set(s => ({ errors: { ...s.errors, [query]: (e as Error).message } })) }
  }
  return {
    lists: {},
    errors: {},
    refresh: query => load(query, null, page => {
      const older = page.next ? (get().lists[query]?.messages ?? []).filter(m => m.id < page.next!) : []
      return { messages: [...page.messages, ...older], next: older.length ? get().lists[query]!.next : page.next, total: page.total }
    }),
    async more(query) {
      const { next } = get().lists[query] ?? {}
      if (!next) return
      await load(query, next, page => {
        const seen = get().lists[query]!.messages.filter(m => m.id >= next)
        return { messages: [...seen, ...page.messages], next: page.next, total: page.total }
      })
    },
    setRead: id => edit(l => ({ ...l, messages: l.messages.map(m => (m.id === id ? { ...m, read: true } : m)) })),
    remove: id => edit(l => (l.messages.some(m => m.id === id) ? { ...l, messages: l.messages.filter(m => m.id !== id), total: l.total - 1 } : l)),
    removeAlias: address => {
      set(s => ({ lists: Object.fromEntries(Object.entries(s.lists).filter(([q]) => new URLSearchParams(q).get('address') !== address)) }))
      edit(l => {
        const messages = l.messages.filter(m => m.address !== address)
        return { ...l, messages, total: l.total - (l.messages.length - messages.length) }
      })
    },
  }
})

useAuthStore.subscribe((now, before) => { if (now.token !== before.token && !now.token) useMessageStore.setState({ lists: {}, errors: {} }) })
