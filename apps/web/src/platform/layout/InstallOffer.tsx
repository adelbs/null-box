// Convite para instalar: aparece uma vez por aparelho, já no login (quem instala antes entra uma vez só).
// Depois de dispensado, a opção continua no login e em Ajustes.
import { useEffect, useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { Download, EllipsisVertical, Share } from 'lucide-react'
import { useInstallMethod, useInstallStore, type InstallMethod } from '../store/install'
import { Button } from '../ui/button'
import { Dialog } from '../ui/dialog'
import { Mark } from './Logo'

export function InstallOffer() {
  const method = useInstallMethod()
  const { offered, markOffered } = useInstallStore()
  const [open, setOpen] = useState(false)

  // Espera um instante: a tela aparece primeiro
  useEffect(() => {
    if (offered || !method) return
    const timer = setTimeout(() => setOpen(true), 1200)
    return () => clearTimeout(timer)
  }, [offered, method])

  return <InstallDialog open={open && !!method} onClose={() => { setOpen(false); markOffered() }} />
}

const STEPS: Record<Exclude<InstallMethod, 'prompt' | null>, ReactNode[]> = {
  ios: [
    <>Toque em <b>Compartilhar</b> <Share className="mb-0.5 inline size-4" /> na barra do Safari</>,
    <>Escolha <b>Adicionar à Tela de Início</b></>,
    <>Toque em <b>Adicionar</b></>,
  ],
  android: [
    <>Abra o menu do navegador <EllipsisVertical className="mb-0.5 inline size-4" /></>,
    <>Escolha <b>Instalar app</b> ou <b>Adicionar à tela inicial</b></>,
  ],
  'mac-safari': [
    <>No menu <b>Arquivo</b> do Safari, escolha <b>Adicionar ao Dock</b></>,
    <>Confirme em <b>Adicionar</b></>,
  ],
}

export function InstallDialog({ open, onClose }: { open: boolean; onClose(): void }) {
  const method = useInstallMethod()
  const install = useInstallStore(s => s.install)
  const [busy, setBusy] = useState(false)

  async function handleInstall() {
    setBusy(true)
    try {
      if (await install()) toast.success(`${__APP_NAME__} instalado. Abra pelo ícone.`)
    } finally {
      setBusy(false)
      onClose()
    }
  }

  return (
    <Dialog open={open} onClose={onClose} title={`Instalar o ${__APP_NAME__}`}
      footer={method === 'prompt'
        ? <>
            <Button variant="ghost" onClick={onClose} disabled={busy}>Agora não</Button>
            <Button onClick={handleInstall} loading={busy}><Download className="size-4" /> Instalar</Button>
          </>
        : <Button onClick={onClose}>Entendi</Button>}>
      <div className="flex items-center gap-4">
        <Mark className="size-14" />
        <p className="text-sm text-muted-foreground">Abre pelo ícone, em tela cheia. No app instalado, você entra com seu e-mail uma vez.</p>
      </div>
      {method && method !== 'prompt' && (
        <ol className="mt-5 space-y-3 text-sm">
          {STEPS[method].map((step, i) => (
            <li key={i} className="flex items-center gap-3">
              <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary-soft text-xs font-semibold text-primary">{i + 1}</span>
              <span>{step}</span>
            </li>
          ))}
        </ol>
      )}
    </Dialog>
  )
}
