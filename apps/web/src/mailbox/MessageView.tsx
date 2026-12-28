import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Copy, ExternalLink, Image, Paperclip, Trash2, TriangleAlert } from 'lucide-react'
import { toast } from 'sonner'
import { api } from '@/platform/lib/api'
import { closeLayersThen } from '@/platform/lib/backLayers'
import { formatDateTime } from '@/platform/lib/utils'
import { Button } from '@/platform/ui/button'
import { Card, CardHeader } from '@/platform/ui/card'
import { Dialog } from '@/platform/ui/dialog'
import { AliasDialog } from './AliasDialog'
import { useAliasStore } from './aliasStore'
import { MessageFrame } from './MessageFrame'
import { senderOf, subjectOf } from './MessageList'
import { useMessageStore, type FullMessage } from './messageStore'
import { BackLink, copyText, Empty, formatDay, Loading } from './parts'
import { linksInText, sanitizeMessage, type MessageLink } from './sanitize'
import { useRegistered } from './useRegistered'
import { countRead, refreshUnread } from './unread'

const size = (bytes: number) => (bytes < 1024 ? `${bytes} B` : bytes < 1024 ** 2 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / 1024 ** 2).toFixed(1).replace('.', ',')} MB`)

export default function MessageView() {
  const { box = '', address = '', id = '' } = useParams()
  const path = `/messages/${box}/${encodeURIComponent(address)}/${id}`
  const navigate = useNavigate()
  const [data, setData] = useState<FullMessage | null>(null)
  const [error, setError] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [registering, setRegistering] = useState(false)
  const onSaved = useRegistered()
  const [busy, setBusy] = useState(false)
  const { domain, load: loadAliases } = useAliasStore()
  const parent = box === 'unregistered' ? `/nao-cadastrados/${encodeURIComponent(address)}` : '/'

  const load = useCallback(async () => {
    setError('')
    try {
      const full = await api.get<FullMessage>(path)
      setData(full)
      if (!full.message.read) {
        await api.post(`${path}/read`)
        useMessageStore.getState().setRead(id)
        countRead(full.message.expiresAt ? 'unregistered' : 'registered', full.message.address)
      }
    } catch (e) { setError((e as Error).message) }
  }, [path, id])
  useEffect(() => { void load() }, [load])
  useEffect(() => { if (!domain) void loadAliases() }, [domain, loadAliases])

  async function remove() {
    setBusy(true)
    try {
      await api.delete(path)
      useMessageStore.getState().remove(id)
      void refreshUnread()
      toast.success('Mensagem excluída')
      closeLayersThen(() => (window.history.state?.idx > 0 ? navigate(-1) : navigate(parent, { replace: true })))
    } catch (e) { toast.error((e as Error).message); setBusy(false) }
  }

  const m = data?.message
  return (
    <>
      <BackLink to={parent}>Voltar</BackLink>
      {error && !m && <Empty title={error}><Button variant="secondary" size="sm" className="mt-3" onClick={load}>Tentar de novo</Button></Empty>}
      {!m && !error && <Loading />}
      {m && (
        <>
          <Card className="p-5">
            <div className="flex items-start justify-between gap-3">
              <h1 className="min-w-0 break-words text-xl font-semibold tracking-tight">{subjectOf(m)}</h1>
              <Button variant="ghost" size="icon" className="-mr-2 -mt-1.5" aria-label="Excluir mensagem" title="Excluir" onClick={() => setDeleting(true)}><Trash2 className="size-[18px]" /></Button>
            </div>
            <p className="mt-2 break-words text-sm"><span className="font-medium">{senderOf(m)}</span>{m.from.name && m.from.address && <span className="[overflow-wrap:anywhere] text-muted-foreground"> {m.from.address}</span>}</p>
            <p className="mt-0.5 break-words text-sm text-muted-foreground">
              Para {m.aliasName ? <Link to={`/aliases/${encodeURIComponent(m.address)}`} className="text-primary underline-offset-4 hover:underline">{m.aliasName}</Link> : null} <span className="[overflow-wrap:anywhere]">{m.address}@{domain}</span>
            </p>
            <p className="mt-0.5 text-sm text-muted-foreground">{formatDateTime(m.receivedAt)}</p>
            {m.expiresAt && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-muted px-3 py-2 text-sm">
                <span>Fora do inventário. Será excluída em {formatDay(m.expiresAt)}.</span>
                <Button size="sm" onClick={() => setRegistering(true)}>Cadastrar alias</Button>
              </div>
            )}
            {!!m.attachments.length && (
              <ul className="mt-3 flex flex-wrap gap-2" aria-label="Anexos">
                {m.attachments.map((a, i) => <li key={i} className="flex min-w-0 max-w-full items-center gap-1.5 rounded-lg bg-muted px-2.5 py-1 text-xs"><Paperclip className="size-3.5 shrink-0" /><span className="truncate">{a.name}</span><span className="shrink-0 text-muted-foreground">{size(a.size)}</span></li>)}
              </ul>
            )}
            {m.warning && <Notice>{m.warning === 'virus' ? 'O verificador encontrou um possível vírus nesta mensagem. Não abra os links.' : 'Esta mensagem parece spam.'}</Notice>}
            {m.unreadable && <Notice>Não foi possível interpretar esta mensagem. Abaixo, o começo do original.</Notice>}
          </Card>
          <Content body={data.body} />
        </>
      )}
      <AliasDialog open={registering} address={address} onClose={() => setRegistering(false)} onSaved={onSaved} />
      <Dialog open={deleting} onClose={() => setDeleting(false)} title="Excluir mensagem?" footer={<Button variant="danger" loading={busy} onClick={remove}>Excluir</Button>}>
        <p className="text-[15px]">Ela sai do app na hora e não dá para recuperar por aqui.</p>
      </Dialog>
    </>
  )
}

const Notice = ({ children }: { children: string }) =>
  <p className="mt-3 flex items-start gap-2 rounded-lg bg-warning-soft px-3 py-2 text-sm text-warning"><TriangleAlert className="mt-0.5 size-4 shrink-0" /> {children}</p>

function Content({ body }: { body: FullMessage['body'] }) {
  const [images, setImages] = useState(false) // só nesta mensagem e só enquanto ela está aberta
  const safe = useMemo(() => (body.html ? sanitizeMessage(body.html, body.inline, images) : null), [body, images])
  const links = useMemo(() => safe?.links ?? linksInText(body.text), [safe, body])
  return (
    <>
      {safe?.hasRemoteImages && !images && (
        <Card className="mt-4 flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm">
          <span className="text-muted-foreground">Imagens externas bloqueadas: elas avisam ao remetente que você abriu.</span>
          <Button variant="secondary" size="sm" onClick={() => setImages(true)}><Image className="size-4" /> Mostrar imagens</Button>
        </Card>
      )}
      <Card className="mt-4 overflow-hidden">
        {safe
          ? <MessageFrame key={String(images)} document={safe.document} />
          : <div className="whitespace-pre-wrap break-words p-5 text-[15px] [overflow-wrap:anywhere]">{body.text.trim() || <span className="text-muted-foreground">Mensagem sem texto.</span>}</div>}
      </Card>
      {body.truncated && <p className="mt-2 text-xs text-muted-foreground">Mensagem muito longa: só o começo é mostrado.</p>}
      {!!links.length && <Links links={links} />}
    </>
  )
}

/** O endereço real de cada link, à vista antes de abrir */
function Links({ links }: { links: MessageLink[] }) {
  return (
    <Card className="mt-4">
      <CardHeader title="Links da mensagem" description="Confira o endereço antes de abrir." />
      {links.map(l => (
        <div key={l.url} className="flex items-center gap-1 border-t py-2.5 pl-5 pr-2">
          <div className="min-w-0 flex-1">
            {l.text && <div className="truncate text-sm font-medium">{l.text}</div>}
            <div className="line-clamp-3 [overflow-wrap:anywhere] text-xs text-muted-foreground"><span className="font-semibold text-foreground">{l.host}</span>{l.url.slice(l.url.indexOf(l.host) + l.host.length)}</div>
            {l.misleading && <div className="mt-1 flex items-center gap-1 text-xs font-medium text-warning"><TriangleAlert className="size-3.5" /> O texto mostra outro endereço</div>}
          </div>
          <Button variant="ghost" size="icon" title="Copiar link" aria-label={`Copiar link de ${l.host}`} onClick={() => copyText(l.url, 'Link copiado')}><Copy className="size-4" /></Button>
          <a href={l.url} target="_blank" rel="noopener noreferrer" title="Abrir em outra aba" aria-label={`Abrir ${l.host} em outra aba`} className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-4 focus-visible:ring-ring"><ExternalLink className="size-4" /></a>
        </div>
      ))}
    </Card>
  )
}
