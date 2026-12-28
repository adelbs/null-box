import { useEffect } from 'react'
import { Delete } from 'lucide-react'
import { PIN_LENGTH } from '../lib/appLock'
import { cn } from '../lib/utils'

interface Props { value: string; onChange(value: string): void; onComplete(pin: string): void; error?: boolean; disabled?: boolean }

const KEY = 'size-[4.25rem] rounded-full text-2xl font-medium outline-none transition-colors hover:bg-muted active:bg-muted focus-visible:ring-4 focus-visible:ring-ring disabled:opacity-40'

/** Indicador de dígitos e teclado numérico. Aceita também o teclado físico. */
export function PinPad({ value, onChange, onComplete, error = false, disabled = false }: Props) {
  function press(digit: string) {
    if (disabled || value.length >= PIN_LENGTH) return
    const next = value + digit
    onChange(next)
    if (next.length === PIN_LENGTH) onComplete(next)
  }
  const erase = () => { if (!disabled) onChange(value.slice(0, -1)) }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) press(e.key)
      else if (e.key === 'Backspace') erase()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  return (
    <div className="flex flex-col items-center gap-8">
      <div role="status" aria-label={`${value.length} de ${PIN_LENGTH} dígitos`} className={cn('flex gap-4', error && 'animate-shake')}>
        {Array.from({ length: PIN_LENGTH }, (_, i) => (
          <span key={i} className={cn('size-3.5 rounded-full border-2', error ? 'border-danger bg-danger' : i < value.length ? 'border-primary bg-primary' : 'border-input')} />
        ))}
      </div>
      <div className="grid grid-cols-3 gap-3">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0'].map(d => d
          ? <button key={d} type="button" onClick={() => press(d)} disabled={disabled} className={cn(KEY, 'border bg-card')}>{d}</button>
          : <span key="vazio" />)}
        <button type="button" onClick={erase} disabled={disabled || !value} aria-label="Apagar dígito" className={cn(KEY, 'grid place-items-center text-muted-foreground')}><Delete className="size-6" /></button>
      </div>
    </div>
  )
}
