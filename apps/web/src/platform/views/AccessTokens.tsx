import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { Copy, KeyRound } from 'lucide-react'
import { api } from '../lib/api'
import { formatDateTime, timeAgo } from '../lib/utils'
import { Button } from '../ui/button'
import { Card, CardHeader, CardRow } from '../ui/card'
import { Dialog } from '../ui/dialog'
import { Input, Label } from '../ui/input'

interface Token { id: string; name: string; createdAt: string; lastUsedAt: string | null }

/** Card de Ajustes para apps com rotas abertas a programas (token: true na API) */
export default function AccessTokens({ description, hint }: { description: string; hint: ReactNode }) {
  const [tokens, setTokens] = useState<Token[] | null>(null)
  const [error, setError] = useState('')
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [created, setCreated] = useState('') // só enquanto a janela está aberta
  const [revoking, setRevoking] = useState<Token | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(() => {
    setError('')
    api.get<{ tokens: Token[] }>('/auth/tokens').then(r => setTokens(r.tokens)).catch(e => setError(e.message))
  }, [])
  useEffect(load, [load])

  async function run(task: () => Promise<void>) {
    setBusy(true)
    try { await task() } catch (e) { toast.error((e as Error).message) } finally { setBusy(false) }
  }
  const create = () => run(async () => {
    const r = await api.post<{ token: string; tokens: Token[] }>('/auth/tokens', { name })
    setTokens(r.tokens)
    setCreated(r.token)
  })
  const revoke = () => run(async () => {
    setTokens((await api.delete<{ tokens: Token[] }>(`/auth/tokens/${revoking!.id}`)).tokens)
    setRevoking(null)
    toast.success('Token revogado')
  })
  const close = () => { setOpen(false); setCreated(''); setName('') }
  const copy = () => navigator.clipboard.writeText(created).then(() => toast.success('Copiado'), () => toast.error('Não foi possível copiar. Selecione o texto e copie.'))

  return (
    <Card>
      <CardHeader title="Tokens de acesso" description={description} action={<Button variant="secondary" size="sm" onClick={() => setOpen(true)}>Criar</Button>} />
      {tokens?.map(t => (
        <CardRow key={t.id} icon={KeyRound} title={t.name} detail={`${t.lastUsedAt ? `Último uso ${timeAgo(t.lastUsedAt)}` : 'Nunca usado'}, criado em ${formatDateTime(t.createdAt)}`}
          action={<Button variant="ghost" size="sm" aria-label={`Revogar: ${t.name}`} onClick={() => setRevoking(t)}>Revogar</Button>} />
      ))}
      {tokens && !tokens.length && <p className="border-t px-5 py-3.5 text-sm text-muted-foreground">Nenhum token.</p>}
      {error && (
        <div className="flex items-center justify-between gap-3 border-t px-5 py-3.5 text-sm">
          <span role="alert" className="text-danger">{error}</span>
          <Button variant="secondary" size="sm" onClick={load}>Tentar de novo</Button>
        </div>
      )}

      <Dialog open={open} onClose={close} title={created ? 'Token criado' : 'Criar token'} description={created ? 'Ele não aparece de novo depois que esta janela fechar.' : undefined}
        footer={created ? <Button onClick={close}>Pronto</Button> : <Button loading={busy} disabled={!name.trim()} onClick={create}>Criar</Button>}>
        {created ? (
          <div className="grid gap-4 text-sm">
            <div className="flex gap-2">
              <Input readOnly aria-label="Token" value={created} onFocus={e => e.target.select()} className="min-w-0 font-mono text-sm" />
              <Button variant="secondary" className="h-11" onClick={copy}><Copy className="size-4" /> Copiar</Button>
            </div>
            <div className="text-muted-foreground">{hint}</div>
          </div>
        ) : (
          <form onSubmit={e => { e.preventDefault(); if (name.trim() && !busy) void create() }}>
            <Label htmlFor="token-name">Onde vai ser usado</Label>
            <Input id="token-name" value={name} maxLength={60} placeholder="Ex.: computador de casa" onChange={e => setName(e.target.value)} />
          </form>
        )}
      </Dialog>
      <Dialog open={!!revoking} onClose={() => setRevoking(null)} title="Revogar token?" footer={<Button variant="danger" loading={busy} onClick={revoke}>Revogar</Button>}>
        <p className="text-[15px]">O que usa “{revoking?.name}” perde o acesso na hora.</p>
      </Dialog>
    </Card>
  )
}
