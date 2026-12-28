import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ExternalLink, Pencil, Power, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { api } from '@/platform/lib/api'
import { closeLayersThen } from '@/platform/lib/backLayers'
import { formatDateTime } from '@/platform/lib/utils'
import { Badge } from '@/platform/ui/badge'
import { Button } from '@/platform/ui/button'
import { Card } from '@/platform/ui/card'
import { Dialog } from '@/platform/ui/dialog'
import { AliasDialog } from './AliasDialog'
import { useAliasStore, type Alias } from './aliasStore'
import { MessageList } from './MessageList'
import { useMessageStore } from './messageStore'
import { BackLink, CopyAddress, Empty, LoadError, Loading, plural } from './parts'
import { refreshUnread } from './unread'

export default function AliasView() {
  const { address = '' } = useParams()
  const { aliases, domain, error, load, save, remove } = useAliasStore()
  const navigate = useNavigate()
  const [deleting, setDeleting] = useState(false)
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

  async function removeAlias() {
    setBusy(true)
    try {
      await api.delete(`/aliases/${encodeURIComponent(address)}`)
      toast.success('Alias excluído')
      closeLayersThen(() => {
        navigate('/aliases', { replace: true })
        remove(address)
        useMessageStore.getState().removeAlias(address)
        void refreshUnread()
      })
    } catch (e) {
      toast.error((e as Error).message)
      setBusy(false)
      void load() // a quantidade pode ter mudado, se parou no meio
    }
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
              <Button variant="secondary" loading={busy && !confirming && !deleting} onClick={() => alias.active ? setConfirming(true) : setActive(true)}><Power className="size-4" /> {alias.active ? 'Desativar' : 'Reativar'}</Button>
              <Button variant="secondary" className="text-danger" onClick={() => { void load(); setDeleting(true) }}><Trash2 className="size-4" /> Excluir</Button>
            </div>
          </Card>
          <h2 className="mb-3 text-lg font-semibold tracking-tight">Mensagens</h2>
          <MessageList query={new URLSearchParams({ address }).toString()} empty={<Empty title="Nenhuma mensagem para este alias" />} />
          <AliasDialog open={editing} onClose={() => setEditing(false)} alias={alias} />
          <Dialog open={confirming} onClose={() => setConfirming(false)} title="Desativar alias?" footer={<Button loading={busy} onClick={() => setActive(false)}>Desativar</Button>}>
            <p className="text-[15px]">As mensagens novas para este endereço serão descartadas, inclusive as de recuperação de senha. As antigas ficam, e dá para reativar depois.</p>
          </Dialog>
          <Dialog open={deleting} onClose={() => setDeleting(false)} title="Excluir alias?" footer={<Button variant="danger" loading={busy} onClick={removeAlias}>Excluir</Button>}>
            <div className="space-y-3 text-[15px]">
              <p>{alias.messages ? <>O alias e <strong>{plural(alias.messages, 'mensagem', 'mensagens')}</strong> serão excluídos. Não dá para recuperar por aqui.</> : 'O alias será excluído. Ele não tem mensagens.'}</p>
              <p>O que continuar chegando vai para Não cadastrados. Para não receber mais, use Desativar.</p>
            </div>
          </Dialog>
        </>
      )}
    </>
  )
}
