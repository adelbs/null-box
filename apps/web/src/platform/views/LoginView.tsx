import { useCallback, useRef, useState, type FormEvent } from 'react'
import { AppWindow } from 'lucide-react'
import { api } from '../lib/api'
import { closeLayersThen, useBackClose } from '../lib/backLayers'
import { cn } from '../lib/utils'
import { useAuthStore, type SignIn } from '../store/auth'
import { isStandalone, useInstallMethod } from '../store/install'
import { InstallDialog, InstallOffer } from '../layout/InstallOffer'
import { Logo } from '../layout/Logo'
import { Button } from '../ui/button'
import { Input, Label } from '../ui/input'

const CODE_LENGTH = 6

/** Recado deixado antes de voltar ao login (ex.: sessão encerrada). Só lido aqui: apagar no início duplicaria no modo estrito. */
const pendingMessage = () => sessionStorage.getItem('loginMessage') ?? ''

export default function LoginView() {
  const signIn = useAuthStore(s => s.signIn)
  const [step, setStep] = useState<'email' | 'code'>('email')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [error, setError] = useState(pendingMessage)
  const [loading, setLoading] = useState(false)
  const [installOpen, setInstallOpen] = useState(false)
  const installMethod = useInstallMethod()

  const backToEmail = useCallback(() => { setStep('email'); setCode(''); setError('') }, [])
  useBackClose(step === 'code', backToEmail)

  async function run(task: () => Promise<void>) {
    sessionStorage.removeItem('loginMessage')
    setError('')
    setLoading(true)
    try { await task() } catch (e) { setError((e as Error).message); setCode('') } finally { setLoading(false) }
  }

  const submitEmail = (e: FormEvent) => {
    e.preventDefault()
    void run(async () => { await api.post('/auth/request-otp', { email }); setStep('code') })
  }

  const submitCode = (value: string) => {
    if (value.length !== CODE_LENGTH || loading) return
    void run(async () => {
      const result = await api.post<SignIn>('/auth/verify-otp', { email, code: value, installed: isStandalone() })
      closeLayersThen(() => signIn(result)) // tira a etapa do código do histórico antes de entrar
    })
  }

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-4 py-10">
      <main className="w-full max-w-sm">
        <Logo className="mb-8 justify-center text-xl" />
        <div className="rounded-2xl border bg-card p-6 sm:p-7">
          {step === 'email' ? (
            <form onSubmit={submitEmail} className="space-y-5">
              <div>
                <h1 className="text-xl font-semibold tracking-tight">Entrar</h1>
                <p className="mt-1 text-sm text-muted-foreground">Você recebe um código de acesso por e-mail.</p>
              </div>
              <div>
                <Label htmlFor="email">E-mail</Label>
                <Input id="email" type="email" autoComplete="email" autoFocus required value={email} onChange={e => setEmail(e.target.value)} />
              </div>
              {error && <p role="alert" className="text-sm text-danger">{error}</p>}
              <Button type="submit" size="lg" className="w-full" loading={loading}>Enviar código</Button>
            </form>
          ) : (
            <form onSubmit={e => { e.preventDefault(); submitCode(code) }} className="space-y-5">
              <div>
                <h1 className="text-xl font-semibold tracking-tight">Digite o código</h1>
                <p className="mt-1 text-sm text-muted-foreground">Se <b className="font-medium text-foreground [overflow-wrap:anywhere]">{email}</b> estiver cadastrado, o código de 6 dígitos chega em instantes.</p>
              </div>
              <CodeInput value={code} disabled={loading} error={!!error} onChange={v => { setCode(v); setError(''); submitCode(v) }} />
              {error && <p role="alert" className="text-sm text-danger">{error}</p>}
              <Button type="submit" size="lg" className="w-full" loading={loading} disabled={code.length !== CODE_LENGTH}>Entrar</Button>
              <p className="text-xs text-muted-foreground">Não chegou? Confira o e-mail e a caixa de spam. Dá para pedir outro depois de 1 minuto, ou de 10 após 3 erros.</p>
              <Button variant="ghost" className="w-full" onClick={backToEmail}>Trocar e-mail ou pedir outro código</Button>
            </form>
          )}
        </div>
        {installMethod && (
          <Button variant="ghost" className="mx-auto mt-5 flex" onClick={() => setInstallOpen(true)}><AppWindow className="size-4" /> Instalar neste aparelho</Button>
        )}
      </main>
      <InstallOffer />
      <InstallDialog open={installOpen} onClose={() => setInstallOpen(false)} />
    </div>
  )
}

/** 6 caixas sobre um campo só: aceita colar e o preenchimento automático do celular */
function CodeInput({ value, onChange, disabled, error }: { value: string; onChange(v: string): void; disabled: boolean; error: boolean }) {
  const ref = useRef<HTMLInputElement>(null)
  return (
    <div className="group relative" onClick={() => ref.current?.focus()}>
      {/* readOnly, e não disabled: manter o foco deixa o teclado aberto para tentar de novo. Sem maxLength, que cortaria um código colado com espaço. */}
      <input ref={ref} autoFocus inputMode="numeric" autoComplete="one-time-code" aria-label="Código de acesso" aria-invalid={error}
        value={value} readOnly={disabled} onChange={e => onChange(e.target.value.replace(/\D/g, '').slice(0, CODE_LENGTH))}
        className="absolute inset-0 z-10 text-base opacity-0" />
      <div aria-hidden className={cn('flex gap-2', error && 'animate-shake')}>
        {Array.from({ length: CODE_LENGTH }, (_, i) => (
          <div key={i} className={cn('flex h-13 min-w-0 flex-1 items-center justify-center rounded-lg border bg-background text-xl font-semibold tabular-nums',
            error ? 'border-danger' : 'border-input', i === Math.min(value.length, CODE_LENGTH - 1) && 'group-focus-within:border-primary group-focus-within:ring-4 group-focus-within:ring-ring')}>
            {value[i]}
          </div>
        ))}
      </div>
    </div>
  )
}
