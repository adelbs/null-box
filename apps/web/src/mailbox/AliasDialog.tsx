import { useEffect, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { toast } from 'sonner'
import { api } from '@/platform/lib/api'
import { Button } from '@/platform/ui/button'
import { Dialog } from '@/platform/ui/dialog'
import { Input, Label, Textarea } from '@/platform/ui/input'
import { useAliasStore, type Alias } from './aliasStore'
import { suggestAddress } from './suggestAddress'

interface Props {
  open: boolean
  onClose(): void
  onSaved?(alias: Alias): void
  /** Editar um cadastro existente */
  alias?: Alias
  /** Cadastrar um endereço já conhecido */
  address?: string
}

/** Cadastrar ou editar um alias */
export function AliasDialog({ open, onClose, onSaved, alias, address: known }: Props) {
  const { domain, save } = useAliasStore()
  const [address, setAddress] = useState('')
  const [name, setName] = useState('')
  const [url, setUrl] = useState('')
  const [description, setDescription] = useState('')
  /** Ainda pode sugerir: a pessoa não mexeu no endereço */
  const [suggest, setSuggest] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const fixed = alias?.address ?? known

  useEffect(() => {
    if (!open) return
    setAddress(fixed ?? ''); setName(alias?.name ?? ''); setUrl(alias?.url ?? ''); setDescription(alias?.description ?? ''); setSuggest(!fixed); setError('')
  }, [open]) // só ao abrir: recarregar a lista não apaga o que foi digitado

  const taken = () => (useAliasStore.getState().aliases ?? []).map(a => a.address)
  function changeName(value: string) {
    setName(value)
    // Uma sugestão só: o endereço não fica mudando a cada letra
    if (suggest && value.trim()) { setAddress(suggestAddress(taken())); setSuggest(false) }
  }

  const ready = !!address.trim() && !!name.trim()
  async function submit() {
    if (!ready || busy) return
    setBusy(true)
    setError('')
    try {
      const body = { name, url, description }
      const res = alias
        ? await api.put<{ alias: Alias }>(`/aliases/${encodeURIComponent(alias.address)}`, body)
        : await api.post<{ alias: Alias }>('/aliases', { ...body, address })
      save(res.alias)
      toast.success(alias ? 'Alias atualizado' : 'Alias cadastrado')
      onClose()
      onSaved?.(res.alias)
    } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }

  return (
    <Dialog open={open} onClose={onClose} title={alias ? 'Editar alias' : 'Cadastrar alias'}
      footer={<Button type="submit" form="alias-form" loading={busy} disabled={!ready}>{alias ? 'Salvar' : 'Cadastrar'}</Button>}>
      <form id="alias-form" className="grid gap-4" onSubmit={e => { e.preventDefault(); void submit() }}>
        <div>
          <Label htmlFor="alias-name">Nome</Label>
          <Input id="alias-name" value={name} maxLength={80} placeholder="Ex.: Loja de tênis" autoComplete="off" onChange={e => changeName(e.target.value)} />
        </div>
        <div>
          <Label htmlFor="alias-address">Endereço</Label>
          <div className="flex gap-2">
            <Input id="alias-address" value={address} disabled={!!fixed} maxLength={200} onChange={e => { setAddress(e.target.value); setSuggest(false) }}
              autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false} />
            {!fixed && <Button type="button" variant="secondary" className="shrink-0" aria-label="Sugerir outro endereço" title="Sugerir outro endereço" onClick={() => { setAddress(suggestAddress(taken())); setSuggest(false) }}><RefreshCw className="size-4" /></Button>}
          </div>
          <p className="mt-1.5 [overflow-wrap:anywhere] text-sm text-muted-foreground">
            {!address.trim() ? 'Digite o nome para receber uma sugestão, ou escreva o seu.' : address.includes('@') ? address.trim().toLowerCase() : `${address.trim().toLowerCase()}@${domain}`}
          </p>
        </div>
        <div>
          <Label htmlFor="alias-url">URL (opcional)</Label>
          <Input id="alias-url" inputMode="url" value={url} maxLength={500} placeholder="Site do serviço" onChange={e => setUrl(e.target.value)}
            autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false} />
        </div>
        <div>
          <Label htmlFor="alias-description">Descrição (opcional)</Label>
          <Textarea id="alias-description" className="min-h-20" value={description} maxLength={500} onChange={e => setDescription(e.target.value)} />
        </div>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      </form>
    </Dialog>
  )
}
