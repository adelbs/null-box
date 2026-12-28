import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { ExternalLink, Pencil, Power } from 'lucide-react'
import { toast } from 'sonner'
import { api } from '@/platform/lib/api'
import { formatDateTime } from '@/platform/lib/utils'
import { Badge } from '@/platform/ui/badge'
import { Button } from '@/platform/ui/button'
import { Card } from '@/platform/ui/card'
import { Dialog } from '@/platform/ui/dialog'
import { AliasDialog } from './AliasDialog'
import { useAliasStore, type Alias } from './aliasStore'
import { MessageList } from './MessageList'
import { BackLink, CopyAddress, Empty, LoadError, Loading } from './parts'

export default function AliasView() {
  const { address = '' } = useParams()
  const { aliases, domain, error, load, save } = useAliasStore()
  const [editing, setEditing] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  useEffect(() => { void load() }, [load])
  const alias = aliases?.find(a => a.address === address)

  async function setActive(active: boolean) {
    setBusy(true)
    try {
      save((await api.put<{ alias: Alias }>(`/aliases/${encodeURIComponent(address)}`, { active })).alias)
      setConfirming(false)
      toast.success(active ? 'Alias reativado' : 'Alias desativado')
    } catch (e) { toast.error((e as Error).message) } finally { setBusy(false) }
  }

  return (
    <>
      <BackLink to="/aliases">Voltar</BackLink>
      {error && <LoadError message={error} onRetry={load} />}
      {!aliases && !error && <Loading />}
      {aliases && !alias && <Empty title="Alias não encontrado" />}
      {alias && (
        <>
          <Card className="mb-6 p-5">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h1 className="min-w-0 break-words text-2xl font-semibold tracking-tight">{alias.name}</h1>
              {!alias.active && <Badge>Desativado</Badge>}
            </div>
            <p className="mt-1 [overflow-wrap:anywhere] text-[15px]">{alias.address}@{domain}</p>
            {alias.url && (
              <a href={alias.url} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex max-w-full items-center gap-1.5 text-sm text-primary underline-offset-4 hover:underline">
                <span className="[overflow-wrap:anywhere]">{alias.url.replace(/^https?:\/\//, '')}</span> <ExternalLink className="size-3.5 shrink-0" />
              </a>
            )}
            {alias.description && <p className="mt-3 whitespace-pre-wrap break-words text-sm">{alias.description}</p>}
            <p className="mt-3 text-xs text-muted-foreground">Cadastrado em {formatDateTime(alias.createdAt)}{!alias.active && '. Mensagens novas são descartadas.'}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <CopyAddress address={`${alias.address}@${domain}`} label="Copiar" />
              <Button variant="secondary" onClick={() => setEditing(true)}><Pencil className="size-4" /> Editar</Button>
              <Button variant="secondary" loading={busy && !confirming} onClick={() => alias.active ? setConfirming(true) : setActive(true)}><Power className="size-4" /> {alias.active ? 'Desativar' : 'Reativar'}</Button>
            </div>
          </Card>
          <h2 className="mb-3 text-lg font-semibold tracking-tight">Mensagens</h2>
          <MessageList query={new URLSearchParams({ address }).toString()} empty={<Empty title="Nenhuma mensagem para este alias" />} />
          <AliasDialog open={editing} onClose={() => setEditing(false)} alias={alias} />
          <Dialog open={confirming} onClose={() => setConfirming(false)} title="Desativar alias?" footer={<Button loading={busy} onClick={() => setActive(false)}>Desativar</Button>}>
            <p className="text-[15px]">As mensagens novas para este endereço serão descartadas, inclusive as de recuperação de senha. As antigas ficam, e dá para reativar depois.</p>
          </Dialog>
        </>
      )}
    </>
  )
}
