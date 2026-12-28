import { create } from 'zustand'
import {
  loadLock, saveLock, clearLock, newSalt, hashPin, isValidPin,
  registerBiometric, verifyBiometric, MAX_ATTEMPTS, LOCK_AFTER_MS,
} from '../lib/appLock'

interface LockState {
  configured: boolean
  locked: boolean
  biometricEnabled: boolean
  attemptsLeft: number
  setupPin(pin: string): Promise<void>
  /** 'blocked' = esgotou as tentativas (a tela encerra a sessão) */
  unlockWithPin(pin: string): Promise<'ok' | 'wrong' | 'blocked'>
  unlockWithBiometric(): Promise<boolean>
  enableBiometric(userName: string): Promise<void>
  disableBiometric(): void
  lock(): void
  clear(): void
}

const initial = loadLock()

export const useLockStore = create<LockState>((set, get) => ({
  configured: !!initial?.hash,
  locked: !!initial?.hash, // sempre abre bloqueado se já houver PIN
  biometricEnabled: !!initial?.biometricCredentialId,
  attemptsLeft: MAX_ATTEMPTS - (initial?.failedAttempts ?? 0),

  async setupPin(pin) {
    if (!isValidPin(pin)) throw new Error('O PIN deve ter 4 dígitos')
    const salt = newSalt()
    saveLock({ salt, hash: await hashPin(pin, salt), failedAttempts: 0, biometricCredentialId: null })
    set({ configured: true, locked: false, biometricEnabled: false, attemptsLeft: MAX_ATTEMPTS })
  },

  async unlockWithPin(pin) {
    const data = loadLock()
    if (!data) return 'blocked'
    if (await hashPin(pin, data.salt) === data.hash) {
      saveLock({ ...data, failedAttempts: 0 })
      set({ locked: false, attemptsLeft: MAX_ATTEMPTS })
      return 'ok'
    }
    const failedAttempts = data.failedAttempts + 1
    saveLock({ ...data, failedAttempts })
    set({ attemptsLeft: Math.max(0, MAX_ATTEMPTS - failedAttempts) })
    return failedAttempts >= MAX_ATTEMPTS ? 'blocked' : 'wrong'
  },

  async unlockWithBiometric() {
    const data = loadLock()
    if (!data?.biometricCredentialId) return false
    const ok = await verifyBiometric(data.biometricCredentialId)
    if (ok) {
      saveLock({ ...data, failedAttempts: 0 })
      set({ locked: false, attemptsLeft: MAX_ATTEMPTS })
    }
    return ok
  },

  async enableBiometric(userName) {
    const data = loadLock()
    if (!data) throw new Error('Configure o PIN primeiro')
    const biometricCredentialId = await registerBiometric(userName)
    saveLock({ ...data, biometricCredentialId })
    set({ biometricEnabled: true })
  },

  disableBiometric() {
    const data = loadLock()
    if (data) saveLock({ ...data, biometricCredentialId: null })
    set({ biometricEnabled: false })
  },

  lock() {
    if (get().configured) set({ locked: true })
  },

  clear() {
    clearLock()
    set({ configured: false, locked: false, biometricEnabled: false, attemptsLeft: MAX_ATTEMPTS })
  },
}))

// Volta a bloquear depois de LOCK_AFTER_MS em segundo plano
let hiddenAt: number | null = null
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); return }
  if (hiddenAt && Date.now() - hiddenAt >= LOCK_AFTER_MS) useLockStore.getState().lock()
  hiddenAt = null
})
