// Atualização do app (PWA). O service worker já troca de versão sozinho (autoUpdate + skipWaiting) e recarrega a página,
// mas no celular o app instalado às vezes fica parado numa versão antiga (o iPhone não fecha o app, a checagem não roda
// ou a troca não recarrega). Por isso o app também lê /version.json (sem cache, fora do precache) ao abrir, ao voltar
// para o app e a cada hora: se a versão publicada for outra, mostra "Nova versão disponível" com o botão Atualizar.
import { create } from 'zustand'

interface UpdateState {
  /** Versão publicada, quando é diferente desta (null = em dia) */
  available: string | null
  updating: boolean
  registration: ServiceWorkerRegistration | null
  setRegistration(registration: ServiceWorkerRegistration): void
  /** Lê a versão publicada e pede ao service worker que procure a nova */
  check(): Promise<void>
  /** Instala o service worker novo (se houver) e recarrega */
  apply(): Promise<void>
  dismiss(): void
}

let checking = false

/** Espera o service worker novo ficar ativo (ou desistir depois de alguns segundos) */
function waitForActivation(registration: ServiceWorkerRegistration, timeoutMs: number) {
  return new Promise<void>(resolve => {
    const worker = registration.installing ?? registration.waiting
    if (!worker) return resolve()
    const timer = setTimeout(resolve, timeoutMs)
    worker.addEventListener('statechange', () => {
      if (worker.state === 'activated' || worker.state === 'redundant') { clearTimeout(timer); resolve() }
    })
    worker.postMessage({ type: 'SKIP_WAITING' })
  })
}

export const useUpdateStore = create<UpdateState>((set, get) => ({
  available: null,
  updating: false,
  registration: null,

  setRegistration(registration) {
    set({ registration })
  },

  async check() {
    if (import.meta.env.DEV || checking || !navigator.onLine) return
    checking = true
    try {
      const res = await fetch('/version.json', { cache: 'no-store' })
      if (!res.ok) return
      const { version } = (await res.json()) as { version?: string }
      if (version && version !== __APP_VERSION__) {
        set({ available: version })
        get().registration?.update().catch(() => {})
      } else {
        set({ available: null })
      }
    } catch {
      // sem rede ou resposta inesperada: tenta de novo na próxima
    } finally {
      checking = false
    }
  },

  async apply() {
    set({ updating: true })
    const { registration } = get()
    try {
      if (registration) {
        await registration.update().catch(() => {})
        await waitForActivation(registration, 10_000)
      }
    } finally {
      window.location.reload()
    }
  },

  dismiss() {
    set({ available: null })
  },
}))
