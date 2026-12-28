import { RefreshCw, X } from 'lucide-react'
import { useUpdateStore } from '../store/update'
import { Button } from '../ui/button'

/** "Nova versão disponível": aparece quando o app ficou numa versão antiga (store/update.ts) */
export function UpdateBanner() {
  const { available, updating, apply, dismiss } = useUpdateStore()
  if (!available) return null
  return (
    <div role="status" className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-50 mx-auto flex max-w-md animate-sheet items-center gap-3 rounded-2xl border bg-card p-3 pl-4 shadow-xl">
      <RefreshCw className="size-5 shrink-0 text-primary" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">Nova versão disponível</p>
        <p className="truncate text-xs text-muted-foreground">Atual {__APP_VERSION__}, nova {available}</p>
      </div>
      <Button size="sm" loading={updating} onClick={apply}>Atualizar</Button>
      <Button variant="ghost" size="icon" onClick={dismiss} disabled={updating} aria-label="Agora não" className="-mr-1 size-9"><X className="size-4" /></Button>
    </div>
  )
}
