import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { Button } from '@/platform/ui/button'
import { AliasDialog } from './AliasDialog'
import { useAliasStore } from './aliasStore'
import { MessageList } from './MessageList'
import { BackLink, Empty } from './parts'
import { useRegistered } from './useRegistered'

export default function UnregisteredAddressView() {
  const { address = '' } = useParams()
  const { domain, load } = useAliasStore()
  const [open, setOpen] = useState(false)
  const onSaved = useRegistered()
  useEffect(() => { if (!domain) void load() }, [domain, load])
  return (
    <>
      <BackLink to="/nao-cadastrados">Voltar</BackLink>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight [overflow-wrap:anywhere]">{address}</h1>
          <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">{address}@{domain}, fora do inventário</p>
        </div>
        <Button onClick={() => setOpen(true)}><Plus className="size-4" /> Cadastrar alias</Button>
      </div>
      <MessageList box="unregistered" query={new URLSearchParams({ box: 'unregistered', address }).toString()} empty={<Empty title="Nenhuma mensagem">As mensagens deste endereço foram excluídas ou já estão no inventário.</Empty>} />
      <AliasDialog open={open} address={address} onClose={() => setOpen(false)} onSaved={onSaved} />
    </>
  )
}
