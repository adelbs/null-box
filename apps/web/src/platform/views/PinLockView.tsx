import { useEffect, useRef, useState } from 'react'
import { Fingerprint } from 'lucide-react'
import { LockScreen } from '../lock/LockScreen'
import { PinPad } from '../lock/PinPad'
import { useAuthStore } from '../store/auth'
import { useLockStore } from '../store/lock'
import { Button } from '../ui/button'

/** Desbloqueio por PIN ou biometria. Errar o PIN 5 vezes encerra a sessão. */
export default function PinLockView() {
  const { biometricEnabled, unlockWithBiometric, unlockWithPin } = useLockStore()
  const { user, logout } = useAuthStore()
  const [value, setValue] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const asked = useRef(false)

  const tryBiometric = () => void unlockWithBiometric().catch(() => {}) // cancelada: fica no PIN

  useEffect(() => {
    if (!biometricEnabled || asked.current) return
    asked.current = true
    tryBiometric()
  })

  async function handleComplete(pin: string) {
    setBusy(true)
    const result = await unlockWithPin(pin)
    if (result === 'ok') return
    if (result === 'blocked') return logout('PIN incorreto muitas vezes. Entre de novo com seu e-mail.')
    const left = useLockStore.getState().attemptsLeft
    setError(`PIN incorreto. ${left === 1 ? 'Resta 1 tentativa' : `Restam ${left} tentativas`}.`)
    setValue('')
    setBusy(false)
  }

  return (
    <LockScreen title={user ? `Olá, ${user.name}` : 'Olá'} subtitle="Digite seu PIN."
      footer={<>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        {biometricEnabled && <Button variant="secondary" onClick={tryBiometric}><Fingerprint className="size-4" /> Usar biometria</Button>}
        <Button variant="ghost" onClick={() => logout()}>Esqueci o PIN: entrar com e-mail</Button>
      </>}>
      <PinPad value={value} onChange={v => { setValue(v); setError('') }} onComplete={handleComplete} error={!!error} disabled={busy} />
    </LockScreen>
  )
}
