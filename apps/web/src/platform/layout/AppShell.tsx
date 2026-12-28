import { useState, type ComponentType } from 'react'
import { NavLink, Outlet, ScrollRestoration, useLocation, useNavigate } from 'react-router-dom'
import { LogOut, Menu, Settings, X, type LucideIcon } from 'lucide-react'
import { closeLayersThen } from '../lib/backLayers'
import { cn } from '../lib/utils'
import { useAuthStore } from '../store/auth'
import { Button } from '../ui/button'
import { Modal } from '../ui/dialog'
import { InstallOffer } from './InstallOffer'
import { Logo } from './Logo'

export interface NavGroup { label?: string; items: { to: string; label: string; icon: LucideIcon; /** Contador à direita */ badge?: ComponentType }[] }

/** Menu: o mesmo na lateral do computador e na gaveta do celular */
function MenuContent({ nav }: { nav: NavGroup[] }) {
  const navigate = useNavigate()
  const { user, logout } = useAuthStore()
  const groups: NavGroup[] = [...nav, { items: [{ to: '/ajustes', label: 'Ajustes', icon: Settings }] }]
  return (
    <>
      <nav className="mt-6 flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-3 pb-4">
        {groups.map((group, i) => (
          <div key={i} className="flex flex-col gap-0.5">
            {group.label && <div className="mb-1 px-3 text-xs font-medium text-muted-foreground">{group.label}</div>}
            {group.items.map(item => (
              <NavLink key={item.to} to={item.to} end={item.to === '/'}
                onClick={e => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey) return
                  e.preventDefault()
                  closeLayersThen(() => navigate(item.to))
                }}
                className={({ isActive }) => cn('flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                  isActive ? 'bg-primary-soft text-primary' : 'text-muted-foreground hover:bg-muted hover:text-foreground')}>
                <item.icon className="size-[18px]" /> <span className="flex-1">{item.label}</span> {item.badge && <item.badge />}
              </NavLink>
            ))}
          </div>
        ))}
      </nav>
      <div className="flex items-center gap-2 border-t px-5 pt-3">
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium">{user?.name}</div>
          <div className="truncate text-xs text-muted-foreground">{user?.email}</div>
        </div>
        <Button variant="ghost" size="icon" onClick={() => closeLayersThen(logout)} aria-label="Sair" title="Sair"><LogOut className="size-4" /></Button>
      </div>
      <p className="px-5 pt-1 text-xs text-muted-foreground">Versão {__APP_VERSION__}</p>
    </>
  )
}

export function AppShell({ nav }: { nav: NavGroup[] }) {
  const { pathname } = useLocation()
  const [drawer, setDrawer] = useState(false)
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[248px_1fr]">
      <aside className="sticky top-0 hidden h-dvh flex-col border-r bg-card py-5 lg:flex">
        <Logo className="px-5" />
        <MenuContent nav={nav} />
      </aside>

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-20 flex items-center gap-1 border-b bg-background px-2 pb-1.5 pt-[max(0.375rem,env(safe-area-inset-top))] lg:hidden">
          <Button variant="ghost" size="icon" onClick={() => setDrawer(true)} aria-label="Abrir menu"><Menu className="size-[22px]" /></Button>
          <Logo />
        </header>
        <main key={pathname} className="mx-auto w-full max-w-5xl flex-1 animate-enter px-4 pb-[calc(3rem+env(safe-area-inset-bottom))] pt-6 sm:px-6 lg:px-10 lg:pt-10">
          <Outlet />
        </main>
      </div>

      <Modal open={drawer} onClose={() => setDrawer(false)} label="Menu" closeOnOutside
        className="inset-y-0 left-0 m-0 h-dvh max-h-none w-[min(19rem,86vw)] animate-drawer border-y-0 border-l-0 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(0.75rem,env(safe-area-inset-top))]">
        <div className="flex items-center justify-between pl-5 pr-2">
          <Logo />
          <Button variant="ghost" size="icon" onClick={() => setDrawer(false)} aria-label="Fechar menu"><X className="size-5" /></Button>
        </div>
        <MenuContent nav={nav} />
      </Modal>
      <InstallOffer />
      <ScrollRestoration />
    </div>
  )
}
