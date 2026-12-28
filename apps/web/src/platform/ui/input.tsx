import type { InputHTMLAttributes } from 'react'
import { cn } from '../lib/utils'

// text-base (16 px): abaixo disso o iPhone aproxima a tela ao focar o campo
export const Input = ({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) => (
  <input {...props} className={cn('h-11 w-full rounded-lg border border-input bg-card px-3.5 text-base outline-none transition-colors placeholder:text-muted-foreground/70 focus-visible:border-primary focus-visible:ring-4 focus-visible:ring-ring disabled:opacity-50', className)} />
)

export const Label = ({ className, ...props }: React.LabelHTMLAttributes<HTMLLabelElement>) =>
  <label {...props} className={cn('mb-1.5 block text-sm font-medium', className)} />


export const Textarea = ({ className, ...props }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) => (
  <textarea {...props} className={cn('field-sizing-content block min-h-40 w-full rounded-lg border border-input bg-card px-3.5 py-2.5 text-base outline-none transition-colors placeholder:text-muted-foreground/70 focus-visible:border-primary focus-visible:ring-4 focus-visible:ring-ring disabled:opacity-50', className)} />
)

export const Select = ({ className, ...props }: React.SelectHTMLAttributes<HTMLSelectElement>) => (
  <select {...props} className={cn('h-11 w-full rounded-lg border border-input bg-card px-3 text-base outline-none focus-visible:border-primary focus-visible:ring-4 focus-visible:ring-ring disabled:opacity-50', className)} />
)
