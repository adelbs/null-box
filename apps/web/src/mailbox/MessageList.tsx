import { useCallback, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { cn, formatDateTime, timeAgo } from '@/platform/lib/utils'
import { Badge } from '@/platform/ui/badge'
import { Button } from '@/platform/ui/button'
import { Card } from '@/platform/ui/card'
import { useMessageStore, type Message } from './messageStore'
import { formatDay, LoadError, Loading } from './parts'
import { usePolling } from './usePolling'

const WEEK = 7 * 24 * 60 * 60 * 1000
const when = (iso: string) => (Date.now() - Date.parse(iso) < WEEK ? timeAgo(iso) : formatDateTime(iso))
export const senderOf = (m: Message) => m.from.name || m.from.address || 'Remetente desconhecido'
export const subjectOf = (m: Message) => m.subject || (m.unreadable ? 'Mensagem ilegível' : 'Sem assunto')

/** query: filtros de GET /messages. showService: diz de qual alias é cada uma */
export function MessageList({ query, box = 'registered', showService, empty }: { query: string; box?: 'registered' | 'unregistered'; showService?: boolean; empty: ReactNode }) {
  const list = useMessageStore(s => s.lists[query])
  const error = useMessageStore(s => s.errors[query])
  const { refresh, more } = useMessageStore.getState()
  const [busy, setBusy] = useState(false)
  const load = useCallback(() => refresh(query), [refresh, query])
  usePolling(load)

  if (!list) return error ? <LoadError message={error} onRetry={load} /> : <Loading />
  return (
    <>
      {error && <LoadError message={error} onRetry={load} />}
      {!list.messages.length && empty}
      {!!list.messages.length && (
        <Card className="divide-y overflow-hidden">
          {list.messages.map(m => (
            <Link key={m.id} to={`/mensagens/${box}/${encodeURIComponent(m.address)}/${m.id}`}
              className="relative block py-3 pl-7 pr-4 outline-none transition-colors hover:bg-muted/60 focus-visible:bg-muted">
              {!m.read && <span role="img" aria-label="Não lida" className="absolute left-3 top-[1.2rem] size-2 rounded-full bg-primary" />}
              <div className="flex items-baseline justify-between gap-3">
                <span className={cn('truncate text-sm', m.read ? 'text-muted-foreground' : 'font-semibold')}>{senderOf(m)}</span>
                <span className="shrink-0 text-xs text-muted-foreground">{when(m.receivedAt)}</span>
              </div>
              <div className={cn('truncate text-[15px]', !m.read && 'font-medium')}>{subjectOf(m)}</div>
              {(showService || m.warning || m.expiresAt) && (
                <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                  {showService && <span className="truncate">{m.service || m.address}</span>}
                  {m.expiresAt && <span>Exclusão em {formatDay(m.expiresAt)}</span>}
                  {m.warning && <Badge tone="warning">{m.warning === 'virus' ? 'Possível vírus' : 'Possível spam'}</Badge>}
                </div>
              )}
            </Link>
          ))}
        </Card>
      )}
      {list.next && (
        <div className="mt-4 text-center">
          <Button variant="secondary" loading={busy} onClick={async () => { setBusy(true); await more(query); setBusy(false) }}>Mostrar mais</Button>
        </div>
      )}
    </>
  )
}
