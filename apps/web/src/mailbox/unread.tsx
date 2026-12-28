// Quantas mensagens não foram lidas, para o menu. Some ao sair da conta.
import { create } from 'zustand'
import type { UnreadCount } from '@api/mailbox/handlers.ts'
import { api } from '@/platform/lib/api'
import { useAuthStore } from '@/platform/store/auth'
import { useAliasStore } from './aliasStore'
import { useUnregisteredStore } from './unregisteredStore'
import { usePolling } from './usePolling'

type Box = keyof UnreadCount
const empty: UnreadCount = { registered: 0, unregistered: 0 }
export const useUnreadStore = create<UnreadCount>(() => empty)

/** Muda a cada leitura: a contagem pedida antes dela chega vencida e é descartada */
let round = 0
let pending: Promise<void> | null = null

async function fetchCount(): Promise<void> {
  const { token } = useAuthStore.getState()
  const mine = round
  try {
    const count = await api.get<UnreadCount>('/unread')
    if (useAuthStore.getState().token === token && mine === round) useUnreadStore.setState(count)
  } catch { /* o menu segue com o último número */ }
}

/** Os contadores do menu pedem ao mesmo tempo: vai um pedido só */
const poll = () => (pending ??= fetchCount().finally(() => { pending = null }))

/** Depois de algo que muda a contagem */
export function refreshUnread(): Promise<void> {
  round++
  return fetchCount()
}

/** Uma mensagem foi lida: desconta na hora do menu e das listas, e confirma com a API */
export function countRead(box: Box, address: string) {
  const less = (n: number) => Math.max(0, n - 1)
  useUnreadStore.setState(s => ({ [box]: less(s[box]) }))
  if (box === 'registered') useAliasStore.setState(s => ({ aliases: s.aliases?.map(a => (a.address === address ? { ...a, unread: less(a.unread) } : a)) ?? null }))
  else useUnregisteredStore.setState(s => ({ groups: s.groups?.map(g => (g.address === address ? { ...g, unread: less(g.unread) } : g)) ?? null }))
  void refreshUnread()
}

useAuthStore.subscribe((now, before) => { if (now.token !== before.token && !now.token) { round++; useUnreadStore.setState(empty) } })

export const UnreadMark = ({ count }: { count: number }) => count
  ? <span className="shrink-0 rounded-full bg-primary-soft px-2 text-xs font-semibold leading-5 text-primary">{count > 999 ? '999+' : count}<span className="sr-only"> {count === 1 ? 'não lida' : 'não lidas'}</span></span>
  : null

function MenuCount({ box }: { box: Box }) {
  const count = useUnreadStore(s => s[box])
  usePolling(poll)
  return <UnreadMark count={count} />
}
export const RegisteredUnread = () => <MenuCount box="registered" />
export const UnregisteredUnread = () => <MenuCount box="unregistered" />
