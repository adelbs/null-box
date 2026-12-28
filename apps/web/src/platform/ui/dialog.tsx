// Janela e gaveta sobre o <dialog> do navegador: foco preso, Esc e fundo inativo já vêm dele.
import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { useBackClose } from '../lib/backLayers'
import { cn } from '../lib/utils'
import { Button } from './button'

interface ModalProps { open: boolean; onClose(): void; label: string; className: string; closeOnOutside?: boolean; children: ReactNode }

function ModalBox({ onClose, label, className, closeOnOutside, children }: Omit<ModalProps, 'open'>) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { if (!ref.current!.open) ref.current!.showModal() }, [])
  return (
    <dialog ref={ref} aria-label={label} onCancel={e => { e.preventDefault(); onClose() }} onClose={onClose}
      onClick={e => { if (closeOnOutside && e.target === ref.current) onClose() }}
      className={cn('fixed flex max-w-none flex-col border bg-card p-0 text-foreground shadow-2xl outline-none backdrop:bg-black/40', className)}>
      {children}
    </dialog>
  )
}

export function Modal({ open, ...props }: ModalProps) {
  useBackClose(open, props.onClose)
  return open ? <ModalBox {...props} /> : null
}

/** Folha que sobe no celular, caixa central no computador. Clicar fora não fecha, para não perder o que foi digitado. */
export function Dialog({ open, onClose, title, description, children, footer }: { open: boolean; onClose(): void; title: string; description?: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <Modal open={open} onClose={onClose} label={title}
      className="mx-0 mb-0 mt-auto max-h-[92dvh] w-full animate-sheet rounded-t-2xl sm:m-auto sm:max-w-lg sm:rounded-2xl">
      <header className="flex items-start justify-between gap-4 border-b px-5 py-4">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
          {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
        </div>
        <Button variant="ghost" size="icon" onClick={onClose} aria-label="Fechar" className="-mr-2 -mt-1 shrink-0"><X className="size-5" /></Button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto p-5">{children}</div>
      {footer && <footer className="flex flex-wrap justify-end gap-2 border-t px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4">{footer}</footer>}
    </Modal>
  )
}
