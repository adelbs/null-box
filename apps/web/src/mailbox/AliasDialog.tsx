import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { api } from '@/platform/lib/api'
import { Button } from '@/platform/ui/button'
import { Dialog } from '@/platform/ui/dialog'
import { Input, Label, Textarea } from '@/platform/ui/input'
import { useAliasStore, type Alias } from './aliasStore'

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
  const [service, setService] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const fixed = alias?.address ?? known

  useEffect(() => {
    if (!open) return
    setAddress(fixed ?? ''); setService(alias?.service ?? ''); setNote(alias?.note ?? ''); setError('')
  }, [open]) // só ao abrir: recarregar a lista não apaga o que foi digitado

  const ready = !!address.trim() && !!service.trim()
  async function submit() {
    if (!ready || busy) return
    setBusy(true)
    setError('')
    try {
      const body = { service, note }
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
          <Label htmlFor="alias-address">Endereço</Label>
          <Input id="alias-address" value={address} disabled={!!fixed} maxLength={200} placeholder="Ex.: loja" onChange={e => setAddress(e.target.value)}
            autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false} />
          <p className="mt-1.5 [overflow-wrap:anywhere] text-sm text-muted-foreground">
            {address.includes('@') ? address.trim().toLowerCase() : `${address.trim().toLowerCase() || 'loja'}@${domain}`}
          </p>
        </div>
        <div>
          <Label htmlFor="alias-service">Serviço</Label>
          <Input id="alias-service" value={service} maxLength={80} placeholder="Onde o endereço é usado" autoComplete="off" onChange={e => setService(e.target.value)} />
        </div>
        <div>
          <Label htmlFor="alias-note">Observação (opcional)</Label>
          <Textarea id="alias-note" className="min-h-20" value={note} maxLength={500} onChange={e => setNote(e.target.value)} />
        </div>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      </form>
    </Dialog>
  )
}
