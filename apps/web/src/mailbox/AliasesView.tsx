import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { PageHeader } from '@/platform/layout/PageHeader'
import { cn } from '@/platform/lib/utils'
import { Badge } from '@/platform/ui/badge'
import { Button } from '@/platform/ui/button'
import { Card } from '@/platform/ui/card'
import { Input } from '@/platform/ui/input'
import { AliasDialog } from './AliasDialog'
import { sortAliases, useAliasStore } from './aliasStore'
import { CopyAddress, Empty, LoadError, Loading, plural } from './parts'
import { UnreadMark } from './unread'
import { usePolling } from './usePolling'

export default function AliasesView() {
  const { aliases, domain, error, search, load, setSearch } = useAliasStore()
  const [creating, setCreating] = useState(false)
  usePolling(load)
  const visible = sortAliases(aliases ?? [], search)

  return (
    <>
      <PageHeader title="Aliases" description="Os endereços que você usa em cada cadastro."
        actions={<Button disabled={!domain} onClick={() => setCreating(true)}><Plus className="size-4" /> Cadastrar</Button>} />
      {error && <LoadError message={error} onRetry={load} />}
      {!aliases && !error && <Loading />}
      {aliases?.length === 0 && (
        <Empty title="Nenhum alias cadastrado">Qualquer endereço <span className="[overflow-wrap:anywhere]">@{domain}</span> já recebe. Cadastre os que você usa para guardar as mensagens deles.</Empty>
      )}
      {!!aliases?.length && (
        <>
          <Input type="search" aria-label="Buscar alias" placeholder="Buscar por nome, endereço ou site" value={search} onChange={e => setSearch(e.target.value)} className="mb-4" />
          {!visible.length && <Empty title="Nada encontrado" />}
          {!!visible.length && (
            <Card className="divide-y overflow-hidden">
              {visible.map(a => (
                <div key={a.address} className="flex items-center gap-1 pr-2 transition-colors hover:bg-muted/60">
                  <Link to={`/aliases/${encodeURIComponent(a.address)}`} className="min-w-0 flex-1 py-3.5 pl-5 outline-none focus-visible:bg-muted">
                    <div className="flex items-center gap-2">
                      <span className={cn('truncate font-medium', !a.active && 'text-muted-foreground')}>{a.name}</span>
                      <UnreadMark count={a.unread} />
                      {!a.active && <Badge>Desativado</Badge>}
                    </div>
                    <div className="truncate text-sm text-muted-foreground">{a.address}@{domain}</div>
                    <div className="text-xs text-muted-foreground">{plural(a.messages, 'mensagem', 'mensagens')}</div>
                  </Link>
                  <CopyAddress address={`${a.address}@${domain}`} />
                </div>
              ))}
            </Card>
          )}
        </>
      )}
      <AliasDialog open={creating} onClose={() => setCreating(false)} />
    </>
  )
}
