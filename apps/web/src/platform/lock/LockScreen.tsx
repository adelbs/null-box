import type { ReactNode } from 'react'
import { Mark } from '../layout/Logo'

/** Moldura das telas de PIN */
export function LockScreen({ title, subtitle, children, footer }: { title: string; subtitle: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-8 px-4 py-8">
      <div className="text-center">
        <Mark className="mx-auto mb-5 size-14" />
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="mx-auto mt-1.5 max-w-xs text-sm text-muted-foreground">{subtitle}</p>
      </div>
      {children}
      <div className="flex min-h-5 flex-col items-center gap-2.5">{footer}</div>
    </div>
  )
}
