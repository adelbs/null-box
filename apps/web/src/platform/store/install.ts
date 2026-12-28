// Instalação como app (PWA).
// Chrome, Edge e Android disparam `beforeinstallprompt`: o evento é guardado e aberto pelo nosso botão. Por isso este
// módulo precisa carregar antes do React. Onde não há evento, mostramos o caminho pelo menu.
import { create } from 'zustand'

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export type InstallMethod = 'prompt' | 'ios' | 'android' | 'mac-safari' | null

const OFFERED_KEY = 'installOffered'

export const isStandalone = () =>
  matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true

function manualMethod(): InstallMethod {
  const ua = navigator.userAgent
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'ios' // iPad se apresenta como Mac
  if (/Android/.test(ua)) return 'android'
  if (/Macintosh/.test(ua) && /Version\/(1[7-9]|[2-9]\d)/.test(ua) && !/Chrome|Chromium|Edg|Firefox|OPR/.test(ua)) return 'mac-safari'
  return null
}

interface InstallState {
  installed: boolean
  promptEvent: BeforeInstallPromptEvent | null
  /** A oferta já apareceu neste aparelho */
  offered: boolean
  markOffered(): void
  /** Abre o pedido do navegador; true = instalou */
  install(): Promise<boolean>
}

export const useInstallStore = create<InstallState>((set, get) => ({
  installed: isStandalone(),
  promptEvent: null,
  offered: localStorage.getItem(OFFERED_KEY) === '1',

  markOffered() {
    localStorage.setItem(OFFERED_KEY, '1')
    set({ offered: true })
  },

  async install() {
    const event = get().promptEvent
    if (!event) return false
    await event.prompt()
    const { outcome } = await event.userChoice
    set({ promptEvent: null }) // o evento só pode ser usado uma vez
    return outcome === 'accepted'
  },
}))

/** Como instalar neste aparelho; null = já instalado ou o navegador não permite */
export const useInstallMethod = (): InstallMethod =>
  useInstallStore(s => (s.installed ? null : s.promptEvent ? 'prompt' : manualMethod()))

window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault()
  useInstallStore.setState({ promptEvent: e as BeforeInstallPromptEvent })
})
window.addEventListener('appinstalled', () => useInstallStore.setState({ installed: true, promptEvent: null }))
