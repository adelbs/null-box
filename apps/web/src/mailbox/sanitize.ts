// O HTML de um e-mail é conteúdo hostil. Três barreiras, cada uma suficiente para impedir script:
//   1. DOMPurify tira script, formulário, mídia, quadros e eventos;
//   2. o quadro (MessageFrame) tem sandbox sem allow-scripts;
//   3. a política do próprio documento só aceita estilo embutido e imagem em data:. Rede, só para imagem e quando pedido.
import DOMPurify from 'dompurify'

export interface MessageLink { text: string; url: string; host: string; /** O texto mostra um endereço que não é o do link */ misleading: boolean }
export interface SafeMessage { document: string; links: MessageLink[]; hasRemoteImages: boolean }

const FORBIDDEN = ['form', 'input', 'button', 'textarea', 'select', 'option', 'dialog', 'audio', 'video', 'source', 'track', 'picture', 'map', 'area', 'link', 'meta', 'base', 'title', 'template', 'slot']
const MAX_LINKS = 60

const parseUrl = (url: string) => {
  try { const u = new URL(url); return u.protocol === 'https:' || u.protocol === 'http:' ? u : null } catch { return null }
}

function describe(text: string, url: URL): MessageLink {
  const shown = text.toLowerCase().match(/(?:[a-z0-9-]+\.)+[a-z]{2,}/)?.[0].replace(/^www\./, '')
  const host = url.hostname.replace(/^www\./, '')
  return { text, url: url.href, host: url.hostname, misleading: !!shown && host !== shown && !host.endsWith(`.${shown}`) }
}

const unique = (links: MessageLink[]) => [...new Map(links.map(l => [l.url, l])).values()].slice(0, MAX_LINKS)

/** Links de uma mensagem só de texto */
export const linksInText = (text: string): MessageLink[] =>
  unique([...text.matchAll(/https?:\/\/[^\s<>"']+/g)].flatMap(m => {
    const url = parseUrl(m[0].replace(/[.,;:!?)\]]+$/, ''))
    return url ? [describe('', url)] : []
  }))

export function sanitizeMessage(html: string, inline: Record<string, string>, remoteImages: boolean): SafeMessage {
  const root = DOMPurify.sanitize(html, {
    WHOLE_DOCUMENT: true,
    RETURN_DOM: true,
    USE_PROFILES: { html: true },
    FORBID_TAGS: FORBIDDEN,
    FORBID_ATTR: ['ping', 'srcset', 'autofocus', 'tabindex', 'accesskey', 'contenteditable', 'popover', 'popovertarget'],
    ALLOW_DATA_ATTR: false,
    ALLOWED_URI_REGEXP: /^(?:https?:|cid:|data:image\/(?:png|jpeg|gif|webp);)/i,
  }) as HTMLElement
  const doc = root.ownerDocument // documento inerte: nada é carregado aqui
  const make = (tag: string, attrs: Record<string, string>, text = '') => {
    const el = doc.createElement(tag)
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v)
    el.textContent = text
    return el
  }

  let hasRemoteImages = /url\(\s*['"]?\s*(?:https?:)?\/\//i.test(root.outerHTML) || !!root.querySelector('[background]')
  for (const img of root.querySelectorAll('img')) {
    const src = img.getAttribute('src') ?? ''
    if (/^cid:/i.test(src)) {
      let id = src.slice(4)
      try { id = decodeURIComponent(id) } catch { /* usa como veio */ }
      const data = inline[id]
      if (data) img.setAttribute('src', data)
      else img.removeAttribute('src')
    } else if (/^https?:/i.test(src)) {
      hasRemoteImages = true
      if (remoteImages) img.setAttribute('src', src.replace(/^http:/i, 'https:'))
      else img.removeAttribute('src') // sem o ícone de imagem quebrada; o texto alternativo continua
    }
  }

  const links: MessageLink[] = []
  for (const a of root.querySelectorAll('a')) {
    const url = parseUrl(a.getAttribute('href') ?? '')
    if (!url) { a.removeAttribute('href'); continue }
    a.setAttribute('target', '_blank')
    a.setAttribute('rel', 'noopener noreferrer')
    a.setAttribute('title', url.href)
    links.push(describe((a.textContent ?? '').replace(/\s+/g, ' ').trim(), url))
  }

  let head = root.querySelector('head')
  if (!head) { head = doc.createElement('head'); root.prepend(head) }
  const policy = `default-src 'none'; style-src 'unsafe-inline'; img-src data:${remoteImages ? ' https:' : ''}`
  head.prepend(
    make('meta', { charset: 'utf-8' }),
    make('meta', { 'http-equiv': 'Content-Security-Policy', content: policy }),
    make('meta', { name: 'referrer', content: 'no-referrer' }),
    make('meta', { 'http-equiv': 'x-dns-prefetch-control', content: 'off' }),
    make('style', {}, 'html{color-scheme:light;background:#fff;color:#1a1a1a}body{margin:16px;font:16px/1.5 system-ui,sans-serif;overflow-wrap:break-word}'),
  )
  // Por último, para valer sobre o que veio na mensagem
  head.append(make('style', {}, 'html,body{height:auto!important}img{max-width:100%!important;height:auto!important}'))
  return { document: `<!doctype html>${root.outerHTML}`, links: unique(links), hasRemoteImages }
}
