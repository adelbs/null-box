import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { AppWindow, Fingerprint, Monitor, Moon, Smartphone, Sun, type LucideIcon } from 'lucide-react'
import { api } from '../lib/api'
import { isBiometricAvailable } from '../lib/appLock'
import { useTheme, type Theme } from '../lib/theme'
import { cn, formatDateTime, timeAgo } from '../lib/utils'
import { InstallDialog } from '../layout/InstallOffer'
import { PageHeader } from '../layout/PageHeader'
import { useAuthStore } from '../store/auth'
import { useInstallMethod, useInstallStore } from '../store/install'
import { useLockStore } from '../store/lock'
import { Badge } from '../ui/badge'
import { Button } from '../ui/button'
import { Card, CardHeader, CardRow } from '../ui/card'

/** extra: cards próprios do app */
export default function SettingsView({ extra }: { extra?: ReactNode }) {
  return (
    <>
      <PageHeader title="Ajustes" />
      <div className="grid gap-5">
        <Appearance />
        <Device />
        <Sessions />
        {extra}
      </div>
      <p className="mt-6 text-xs text-muted-foreground">{__APP_NAME__}, versão {__APP_VERSION__}</p>
    </>
  )
}

const THEMES: { value: Theme; label: string; icon: LucideIcon }[] = [
  { value: 'light', label: 'Claro', icon: Sun },
  { value: 'dark', label: 'Escuro', icon: Moon },
  { value: 'system', label: 'Sistema', icon: Monitor },
]

function Appearance() {
  const { theme, setTheme } = useTheme()
  return (
    <Card>
      <CardHeader title="Aparência" description="Vale só para este aparelho." />
      <div role="group" aria-label="Tema" className="mx-5 mb-5 grid max-w-md grid-cols-3 gap-1 rounded-xl bg-muted p-1">
        {THEMES.map(o => (
          <button key={o.value} type="button" aria-pressed={theme === o.value} onClick={() => setTheme(o.value)}
            className={cn('flex items-center justify-center gap-2 rounded-lg py-2 text-sm font-medium outline-none focus-visible:ring-4 focus-visible:ring-ring',
              theme === o.value ? 'bg-card shadow-sm' : 'text-muted-foreground hover:text-foreground')}>
            <o.icon className="size-4" /> {o.label}
          </button>
        ))}
      </div>
    </Card>
  )
}

function Device() {
  const { biometricEnabled, enableBiometric, disableBiometric } = useLockStore()
  const user = useAuthStore(s => s.user)
  const installed = useInstallStore(s => s.installed)
  const method = useInstallMethod()
  const [bioAvailable, setBioAvailable] = useState(false)
  const [installOpen, setInstallOpen] = useState(false)
  useEffect(() => { void isBiometricAvailable().then(setBioAvailable) }, [])

  async function toggleBiometric() {
    if (biometricEnabled) return disableBiometric()
    try { await enableBiometric(user?.email ?? 'usuario') } catch { toast.error('A biometria não foi ativada. Tente de novo.') }
  }

  return (
    <Card>
      <CardHeader title="Este aparelho" description="O PIN é pedido ao abrir o app e depois de 5 minutos em segundo plano." />
      <CardRow icon={Fingerprint} title="Biometria" detail={!bioAvailable ? 'Indisponível neste aparelho' : biometricEnabled ? 'Ativada' : 'Desativada'}
        action={bioAvailable && <Button variant="secondary" size="sm" onClick={toggleBiometric}>{biometricEnabled ? 'Desativar' : 'Ativar'}</Button>} />
      <CardRow icon={AppWindow} title="App" detail={installed ? 'Instalado' : method ? 'Abre pelo ícone, em tela cheia' : 'Este navegador não instala apps'}
        action={method && <Button variant="secondary" size="sm" onClick={() => setInstallOpen(true)}>Instalar</Button>} />
      <InstallDialog open={installOpen} onClose={() => setInstallOpen(false)} />
    </Card>
  )
}

interface Session { id: string; device: string; createdAt: string; lastSeenAt: string; current: boolean }

function Sessions() {
  const logout = useAuthStore(s => s.logout)
  const [sessions, setSessions] = useState<Session[] | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')

  const load = useCallback(() => {
    setError('')
    api.get<{ sessions: Session[] }>('/auth/sessions').then(r => setSessions(r.sessions)).catch(e => setError(e.message))
  }, [])
  useEffect(load, [load])

  async function run(id: string, message: string, task: () => Promise<{ sessions: Session[] }>) {
    setBusy(id)
    try { setSessions((await task()).sessions); toast.success(message) } catch (e) { toast.error((e as Error).message) } finally { setBusy('') }
  }

  return (
    <Card>
      <CardHeader title="Aparelhos conectados" description="Cada login vale por 30 dias."
        action={sessions && sessions.length > 1 && (
          <Button variant="ghost" size="sm" loading={busy === 'outros'} onClick={() => run('outros', 'Os outros aparelhos foram desconectados', () => api.post('/auth/sessions/logout-others'))}>Sair dos outros</Button>
        )} />
      {sessions?.map(s => (
        <CardRow key={s.id} icon={/iPhone|iPad|Android/.test(s.device) ? Smartphone : Monitor}
          title={<>{s.device}{s.current && <Badge tone="primary">Este aparelho</Badge>}</>}
          detail={`Último acesso ${timeAgo(s.lastSeenAt)}, conectado em ${formatDateTime(s.createdAt)}`}
          action={<Button variant="ghost" size="sm" loading={busy === s.id} aria-label={`Sair: ${s.device}`}
            onClick={() => s.current ? logout() : run(s.id, `${s.device} foi desconectado`, () => api.delete(`/auth/sessions/${s.id}`))}>Sair</Button>} />
      ))}
      {!sessions && !error && <div className="mx-5 mb-5 h-12 animate-pulse rounded-lg bg-muted" />}
      {error && (
        <div className="flex items-center justify-between gap-3 border-t px-5 py-3.5 text-sm">
          <span role="alert" className="text-danger">{error}</span>
          <Button variant="secondary" size="sm" onClick={load}>Tentar de novo</Button>
        </div>
      )}
    </Card>
  )
}
