import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { cn } from '../lib/utils'

// min-w-0: dentro de um grid, conteúdo largo (código, tabela) rola no cartão em vez de alargar a página
export const Card = ({ className, children }: { className?: string; children: ReactNode }) =>
  <section className={cn('min-w-0 rounded-2xl border bg-card', className)}>{children}</section>

export function CardHeader({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 p-5 pb-3">
      <div>
        <h2 className="text-[15px] font-semibold">{title}</h2>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      {action}
    </div>
  )
}

export function CardRow({ icon: Icon, title, detail, action }: { icon: LucideIcon; title: ReactNode; detail: string; action?: ReactNode }) {
  return (
    <div className="flex items-center gap-3 border-t px-5 py-3.5">
      <Icon className="size-5 shrink-0 text-muted-foreground" />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium">{title}</div>
        <div className="text-xs text-muted-foreground">{detail}</div>
      </div>
      {action}
    </div>
  )
}
