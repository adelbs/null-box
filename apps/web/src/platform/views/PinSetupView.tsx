import { useEffect, useState } from 'react'
import { Fingerprint } from 'lucide-react'
import { isBiometricAvailable } from '../lib/appLock'
import { LockScreen } from '../lock/LockScreen'
import { PinPad } from '../lock/PinPad'
import { useAuthStore } from '../store/auth'
import { useLockStore } from '../store/lock'
import { Button } from '../ui/button'

/** Obrigatória depois do login: cria o PIN deste aparelho e oferece a biometria */
export default function PinSetupView() {
  const { setupPin, enableBiometric } = useLockStore()
  const user = useAuthStore(s => s.user)
  const [step, setStep] = useState<'create' | 'confirm' | 'biometric'>('create')
  const [first, setFirst] = useState('')
  const [value, setValue] = useState('')
  const [error, setError] = useState('')
  const [bioAvailable, setBioAvailable] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => { void isBiometricAvailable().then(setBioAvailable) }, [])

  async function handleComplete(pin: string) {
    if (step === 'create') { setFirst(pin); setValue(''); setStep('confirm'); return }
    if (pin !== first) { setError('Os PINs não são iguais. Crie de novo.'); setFirst(''); setValue(''); setStep('create'); return }
    if (bioAvailable) { setStep('biometric'); return }
    await setupPin(pin)
  }

  async function finish(withBiometric: boolean) {
    setBusy(true)
    // A biometria vem depois do PIN; se a pessoa cancelar, segue só com ele
    await setupPin(first)
    if (withBiometric) await enableBiometric(user?.email ?? 'usuario').catch(() => {})
  }

  if (step === 'biometric') {
    return (
      <LockScreen title="Usar biometria?" subtitle="Abra o app com a digital ou o rosto. O PIN continua valendo.">
        <Fingerprint className="size-16 text-primary" strokeWidth={1.4} />
        <div className="flex w-full max-w-xs flex-col gap-2">
          <Button size="lg" onClick={() => finish(true)} loading={busy}>Ativar biometria</Button>
          <Button variant="ghost" size="lg" onClick={() => finish(false)} disabled={busy}>Agora não</Button>
        </div>
      </LockScreen>
    )
  }

  return (
    <LockScreen
      title={step === 'create' ? 'Crie um PIN' : 'Confirme o PIN'}
      subtitle={step === 'create' ? '4 dígitos, só neste aparelho. Protege o app se alguém pegar seu aparelho desbloqueado.' : 'Digite o mesmo PIN de novo.'}
      footer={error && <p role="alert" className="text-sm text-danger">{error}</p>}>
      <PinPad value={value} onChange={v => { setValue(v); setError('') }} onComplete={handleComplete} />
    </LockScreen>
  )
}
