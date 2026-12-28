import { cn } from '../lib/utils'

export const Mark = ({ className }: { className?: string }) => <img src="/favicon.svg" alt="" className={cn('size-8', className)} />

export const Logo = ({ className }: { className?: string }) => (
  <div className={cn('flex items-center gap-2.5 text-[17px] font-semibold tracking-tight', className)}><Mark /> {__APP_NAME__}</div>
)
