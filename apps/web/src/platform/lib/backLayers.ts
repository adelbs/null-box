// O botão voltar (Android e navegador) fecha primeiro o que está por cima: janela, gaveta, etapa. Só depois troca de tela.
// Cada camada aberta cria uma entrada no histórico, com a mesma URL e um número crescente. O voltar consome a entrada e
// fecha a camada. Fechar pela interface desfaz a entrada, se ela ainda for a atual; se uma navegação aconteceu no meio,
// a entrada fica "morta" e é pulada quando o voltar chegar nela.
import { useEffect, useRef } from 'react'

const stack: { seq: number; close: () => void }[] = [] // a mais recente por último
let lastSeq = 0
let afterClose: (() => void) | null = null

const layerOf = (state: { layer?: number } | null) => state?.layer ?? 0

window.addEventListener('popstate', e => {
  const landing = layerOf(e.state)
  while (stack.length && stack.at(-1)!.seq > landing) stack.pop()!.close()
  if (afterClose) {
    if (landing) return history.back() // ainda numa entrada de camada
    const fn = afterClose
    afterClose = null
    return fn()
  }
  if (landing && !stack.some(l => l.seq === landing)) history.back() // entrada morta
})

function openLayer(close: () => void) {
  const seq = (lastSeq = Math.max(Date.now(), lastSeq + 1)) // maior que as de antes de recarregar a página
  history.pushState({ ...history.state, layer: seq }, '')
  stack.push({ seq, close })
  return seq
}

function closeLayer(seq: number) {
  const i = stack.findIndex(l => l.seq === seq)
  if (i === -1) return // já fechada pelo voltar
  stack.splice(i, 1)
  setTimeout(() => { if (layerOf(history.state) === seq) history.back() }) // depois do clique, que pode ter navegado
}

/** Fecha todas as camadas e só então executa fn. Use para navegar a partir de uma gaveta ou janela. */
export function closeLayersThen(fn: () => void) {
  while (stack.length) stack.pop()!.close()
  if (!layerOf(history.state)) return fn()
  afterClose = fn
  history.back()
}

/** Enquanto `open`, o voltar chama onClose em vez de trocar de tela */
export function useBackClose(open: boolean, onClose: () => void) {
  const latest = useRef(onClose)
  useEffect(() => { latest.current = onClose })
  useEffect(() => {
    if (!open) return
    const seq = openLayer(() => latest.current())
    return () => closeLayer(seq)
  }, [open])
}
