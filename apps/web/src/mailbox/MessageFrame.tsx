import { useEffect, useRef } from 'react'

const MIN = 160
const MAX = 20_000

/**
 * Mostra um documento já sanitizado (sanitize.ts), isolado do app. O sandbox não tem allow-scripts; allow-same-origin existe
 * só para medir a altura daqui de fora, e sem script lá dentro não dá acesso a nada. Links abrem em outra aba.
 */
export function MessageFrame({ document: html }: { document: string }) {
  const ref = useRef<HTMLIFrameElement>(null)

  useEffect(() => {
    const frame = ref.current!
    let width = 0
    // Uma medida por carga ou mudança de largura, sempre a partir da mesma altura: um e-mail com 200vh não cresce sem parar
    const measure = () => {
      const root = frame.contentDocument?.documentElement
      if (!root) return
      frame.style.height = `${MIN}px`
      frame.style.height = `${Math.min(MAX, Math.max(MIN, root.scrollHeight + 20))}px` // 20: barra de rolagem lateral
    }
    const observer = new ResizeObserver(() => {
      if (frame.clientWidth === width) return
      width = frame.clientWidth
      measure()
    })
    frame.addEventListener('load', measure)
    observer.observe(frame)
    return () => { frame.removeEventListener('load', measure); observer.disconnect() }
  }, [])

  return <iframe ref={ref} title="Conteúdo da mensagem" srcDoc={html} referrerPolicy="no-referrer"
    sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox" className="block h-40 w-full border-0 bg-white" />
}
