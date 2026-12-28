import { useEffect } from 'react'

const INTERVAL = 20_000

/** Busca ao abrir a tela, ao voltar para o app e a cada 20 s, só com o app visível */
export function usePolling(load: () => unknown) {
  useEffect(() => {
    const run = () => { if (document.visibilityState === 'visible') void load() }
    run()
    const timer = setInterval(run, INTERVAL)
    document.addEventListener('visibilitychange', run)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', run) }
  }, [load])
}
