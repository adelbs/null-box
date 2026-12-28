// Peças pequenas repetidas nas telas do Null Box.
import type { ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, Copy } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/platform/ui/button'
import { Card } from '@/platform/ui/card'

export async function copyText(text: string, message = 'Copiado') {
  try { await navigator.clipboard.writeText(text); toast.success(message) } catch { toast.error('Não foi possível copiar. Selecione o texto e copie.') }
}

export const CopyAddress = ({ address, label }: { address: string; label?: string }) => (
  <Button variant={label ? 'secondary' : 'ghost'} size={label ? 'md' : 'icon'} title="Copiar endereço" aria-label={`Copiar ${address}`}
    onClick={() => copyText(address, 'Endereço copiado')}><Copy className="size-4" /> {label}</Button>
)

/** Volta para a tela anterior do app, na posição em que estava; aberto direto pelo endereço, vai para `to` */
export function BackLink({ to, children }: { to: string; children: ReactNode }) {
  const navigate = useNavigate()
  return <Link to={to} onClick={e => { if (e.metaKey || e.ctrlKey || e.shiftKey || !(window.history.state?.idx > 0)) return; e.preventDefault(); navigate(-1) }}
    className="mb-3 inline-flex items-center gap-1.5 rounded text-sm font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-4 focus-visible:ring-ring">
    <ArrowLeft className="size-4" /> {children}
  </Link>
}

export const Empty = ({ title, children }: { title: string; children?: ReactNode }) => (
  <Card className="px-6 py-10 text-center">
    <p className="font-medium">{title}</p>
    {children && <div className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">{children}</div>}
  </Card>
)

export const LoadError = ({ message, onRetry }: { message: string; onRetry(): void }) => (
  <Card className="mb-4 flex items-center justify-between gap-3 px-5 py-3.5 text-sm">
    <span role="alert" className="text-danger">{message}</span>
    <Button variant="secondary" size="sm" onClick={onRetry}>Tentar de novo</Button>
  </Card>
)

export const Loading = () => <div aria-label="Carregando" className="h-40 animate-pulse rounded-2xl bg-muted" />

const day = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeZone: 'America/Sao_Paulo' })
export const formatDay = (iso: string) => day.format(new Date(iso))

export const plural = (n: number, one: string, many: string) => `${n.toLocaleString('pt-BR')} ${n === 1 ? one : many}`
