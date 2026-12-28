// Monta o app: rotas do projeto dentro do login, do PIN e do menu, com instalação e aviso de versão.
import { StrictMode, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, Navigate, RouterProvider, type RouteObject } from 'react-router-dom'
import { registerSW } from 'virtual:pwa-register'
import { Toaster } from 'sonner'
import './store/install' // guarda o pedido de instalação do navegador antes do React
import { useTheme } from './lib/theme'
import { checkSession, useAuthStore } from './store/auth'
import { useLockStore } from './store/lock'
import { useUpdateStore } from './store/update'
import { AppShell, type NavGroup } from './layout/AppShell'
import { UpdateBanner } from './layout/UpdateBanner'
import LoginView from './views/LoginView'
import PinLockView from './views/PinLockView'
import PinSetupView from './views/PinSetupView'
import SettingsView from './views/SettingsView'

/** Logado → PIN criado → desbloqueado. Enquanto bloqueado, nada do app é renderizado. */
function Private({ children }: { children: ReactNode }) {
  const token = useAuthStore(s => s.token)
  const { configured, locked } = useLockStore()
  if (!token) return <Navigate to="/login" replace />
  if (!configured) return <PinSetupView />
  return locked ? <PinLockView /> : children
}

function PublicOnly({ children }: { children: ReactNode }) {
  return useAuthStore(s => s.token) ? <Navigate to="/" replace /> : children
}

function Notices() {
  const dark = useTheme(s => s.dark)
  return <><Toaster position="top-center" richColors closeButton theme={dark ? 'dark' : 'light'} /><UpdateBanner /></>
}

/** settings: cards do app em Ajustes */
export function startApp({ nav, routes, settings }: { nav: NavGroup[]; routes: RouteObject[]; settings?: ReactNode }) {
  registerSW({ immediate: true, onRegisteredSW: (_url, registration) => { if (registration) useUpdateStore.getState().setRegistration(registration) } })
  const check = () => void useUpdateStore.getState().check()
  check()
  setInterval(check, 60 * 60 * 1000)
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check() })
  void checkSession()

  const router = createBrowserRouter([
    { path: '/login', element: <PublicOnly><LoginView /></PublicOnly> },
    { path: '/', element: <Private><AppShell nav={nav} /></Private>, children: [...routes, { path: 'ajustes', element: <SettingsView extra={settings} /> }] },
    { path: '*', element: <Navigate to="/" replace /> },
  ])
  createRoot(document.getElementById('root')!).render(<StrictMode><RouterProvider router={router} /><Notices /></StrictMode>)
}
