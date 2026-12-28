// Lê o e-mail original. Nada aqui confia no conteúdo: e-mail quebrado ou hostil vira uma mensagem "ilegível", nunca um erro.
import PostalMime, { type Address, type Email } from 'postal-mime'

/** Só o começo do original é lido. O que passa disso é anexo grande, que o app não abre. */
export const READ_LIMIT = 10 * 1024 * 1024
/** A resposta da Lambda tem limite de 6 MB */
const BODY_LIMIT = 1_000_000
const INLINE_LIMIT = 1_500_000

export interface Attachment { name: string; type: string; size: number }

export interface Header {
  from: { name: string; address: string }
  subject: string
  attachments: Attachment[]
  /** true = o conteúdo não pôde ser interpretado */
  unreadable: boolean
}

export interface Body {
  /** Só quando não há HTML: os dois juntos poderiam passar do limite da resposta */
  text: string
  html: string
  /** Imagens que vieram dentro do e-mail: Content-ID → data URI */
  inline: Record<string, string>
  truncated: boolean
}

const parse = (raw: Uint8Array) => PostalMime.parse(raw, { maxNestingDepth: 50, maxHeadersSize: 512 * 1024, maxPartCount: 500, maxRfc822NestingDepth: 3, maxForwardedAddresses: 500 })

// Algumas versões do Node leem windows-1252 como latin1 (visto na 22.20), e aspas curvas, travessão e € viram caracteres
// de controle. Eles não têm outro uso em e-mail: volta ao que deveriam ser.
const WINDOWS_1252 = '€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ'
const fix = (s: string | undefined | null) => (s ?? '').replace(/[\u0080-\u009f]/g, c => WINDOWS_1252[c.charCodeAt(0) - 0x80]!)

// Quebras de linha e caracteres invisíveis que mudam a direção do texto servem para disfarçar remetente e assunto
const clean = (s: string | undefined | null, max: number) =>
  [...fix(s).replace(/[\p{Cc}\u200b-\u200f\u202a-\u202e\u2066-\u2069]+/gu, ' ').trim()].slice(0, max).join('')

function sender(from: Address | undefined) {
  const box = from?.group ? from.group[0] : from
  return { name: clean(box?.name, 200), address: clean(box?.address, 320) }
}

const sizeOf = (content: ArrayBuffer | Uint8Array | string) => typeof content === 'string' ? Buffer.byteLength(content) : content.byteLength
const isInline = (a: Email['attachments'][number]) => !!a.related && !!a.contentId && a.mimeType.startsWith('image/')

export async function readHeader(raw: Uint8Array): Promise<Header> {
  try {
    const mail = await parse(raw)
    return {
      from: sender(mail.from ?? mail.sender),
      subject: clean(mail.subject, 500),
      attachments: mail.attachments.filter(a => !isInline(a)).slice(0, 50)
        .map(a => ({ name: clean(a.filename, 200) || 'sem nome', type: clean(a.mimeType, 100), size: sizeOf(a.content) })),
      unreadable: false,
    }
  } catch {
    return { from: { name: '', address: '' }, subject: '', attachments: [], unreadable: true }
  }
}

export async function readBody(raw: Uint8Array): Promise<Body> {
  try {
    const mail = await parse(raw)
    const inline: Body['inline'] = {}
    let room = INLINE_LIMIT
    for (const a of mail.attachments.filter(isInline)) {
      if (!/^image\/(png|jpeg|gif|webp)$/.test(a.mimeType) || sizeOf(a.content) > room) continue
      room -= sizeOf(a.content)
      inline[a.contentId!.replace(/^<|>$/g, '')] = `data:${a.mimeType};base64,${Buffer.from(a.content as ArrayBuffer).toString('base64')}`
    }
    const html = fix(mail.html)
    const text = html.trim() ? '' : fix(mail.text)
    return { text: text.slice(0, BODY_LIMIT), html: html.slice(0, BODY_LIMIT), inline, truncated: text.length > BODY_LIMIT || html.length > BODY_LIMIT }
  } catch {
    // Sem interpretar: o começo do original, como texto
    return { text: Buffer.from(raw.subarray(0, 100_000)).toString('utf-8'), html: '', inline: {}, truncated: raw.length > 100_000 }
  }
}
