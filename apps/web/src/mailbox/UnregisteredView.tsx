import { useState } from 'react'
import { Link } from 'react-router-dom'
import { PageHeader } from '@/platform/layout/PageHeader'
import { Button } from '@/platform/ui/button'
import { Card } from '@/platform/ui/card'
import { AliasDialog } from './AliasDialog'
import { Empty, formatDay, LoadError, Loading, plural } from './parts'
import { useRegistered } from './useRegistered'
import { useUnregisteredStore } from './unregisteredStore'
import { usePolling } from './usePolling'

/** Quantas há, no menu */
export function UnregisteredBadge() {
  const { total, count } = useUnregisteredStore()
  usePolling(count)
  return total ? <span className="rounded-full bg-muted px-2 text-xs font-medium leading-5 text-muted-foreground">{total > 999 ? '999+' : total}</span> : null
}

export default function UnregisteredView() {
  const { groups, next, error, refresh, more } = useUnregisteredStore()
  const [address, setAddress] = useState('')
  const [busy, setBusy] = useState(false)
  const onSaved = useRegistered()
  usePolling(refresh)

  return (
    <>
      <PageHeader title="Não cadastrados" description="Mensagens para endereços fora do inventário. São excluídas em 7 dias, se você não cadastrar o alias." />
      {error && <LoadError message={error} onRetry={refresh} />}
      {!groups && !error && <Loading />}
      {groups?.length === 0 && <Empty title="Nenhuma mensagem" />}
      {!!groups?.length && (
        <Card className="divide-y overflow-hidden">
          {groups.map(g => (
            <div key={g.address} className="flex items-center gap-3 pr-4 transition-colors hover:bg-muted/60">
              <Link to={`/nao-cadastrados/${encodeURIComponent(g.address)}`} className="min-w-0 flex-1 py-3.5 pl-5 outline-none focus-visible:bg-muted">
                <div className="truncate font-medium">{g.address}</div>
                <div className="truncate text-sm text-muted-foreground">{g.from.name || g.from.address || 'Remetente desconhecido'}: {g.subject || 'Sem assunto'}</div>
                <div className="text-xs text-muted-foreground">{plural(g.messages, 'mensagem', 'mensagens')}, exclusão {g.messages > 1 && 'a partir de '}{g.messages === 1 && 'em '}{formatDay(g.expiresAt)}</div>
              </Link>
              <Button variant="secondary" size="sm" aria-label={`Cadastrar ${g.address}`} onClick={() => setAddress(g.address)}>Cadastrar</Button>
            </div>
          ))}
        </Card>
      )}
      {next && (
        <div className="mt-4 text-center">
          <Button variant="secondary" loading={busy} onClick={async () => { setBusy(true); await more(); setBusy(false) }}>Mostrar mais</Button>
        </div>
      )}
      <AliasDialog open={!!address} address={address} onClose={() => setAddress('')} onSaved={onSaved} />
    </>
  )
}
