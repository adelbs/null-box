import { create } from 'zustand'
import { api } from '../lib/api'
import { useLockStore } from './lock'

export interface Me { email: string; name: string }
export interface SignIn { token: string; user: Me }

interface AuthState {
  token: string | null
  user: Me | null
  signIn(result: SignIn): void
  /** Sai deste aparelho: encerra a sessão no servidor e apaga token e PIN daqui */
  logout(message?: string): void
  /** Só limpa o aparelho (a sessão já não existe no servidor) */
  clearLocal(message?: string): void
}

const storedUser = (): Me | null => {
  try { return JSON.parse(localStorage.getItem('user') ?? 'null') } catch { return null }
}

export const useAuthStore = create<AuthState>((set, get) => ({
  token: localStorage.getItem('token'),
  user: storedUser(),

  signIn({ token, user }) {
    localStorage.setItem('token', token)
    localStorage.setItem('user', JSON.stringify(user))
    set({ token, user })
  },

  logout(message) {
    // Melhor esforço: sem rede, a sessão vence em 30 dias ou pode ser encerrada de outro aparelho
    const { token } = get()
    if (token) fetch('/api/auth/logout', { method: 'POST', headers: { Authorization: `Bearer ${token}` }, keepalive: true }).catch(() => {})
    get().clearLocal(message)
  },

  clearLocal(message) {
    localStorage.removeItem('token')
    localStorage.removeItem('user')
    if (message) sessionStorage.setItem('loginMessage', message)
    useLockStore.getState().clear()
    set({ token: null, user: null })
  },
}))

/** Ao abrir o app: confere se a sessão ainda existe (401 volta ao login) e atualiza o nome */
export async function checkSession() {
  const { token } = useAuthStore.getState()
  if (!token) return
  try {
    const user = await api.get<Me>('/auth/me')
    if (useAuthStore.getState().token === token) useAuthStore.getState().signIn({ token, user })
  } catch { /* sem rede: segue com o que há no aparelho */ }
}
