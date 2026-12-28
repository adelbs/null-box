import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createAlias, updateAlias } from '../../src/mailbox/aliases.ts'
import { inbound, inboundKey } from '../../src/mailbox/inbound.ts'
import { listEntries, readContent, readMessages, type Box } from '../../src/mailbox/messages.ts'
import { listKeys } from '../../src/platform/lib/storage.ts'

const DATA = process.env.LOCAL_DATA_DIR!
const sample = (name: string) => readFileSync(join(import.meta.dirname, '../../samples', `${name}.eml`))
const plain = 'From: a@b.example\nSubject: Oi\n\nTexto'
let n = 0

const event = (messageId: string, to: string[], extra = {}) =>
  ({ Records: [{ ses: { mail: { messageId, timestamp: new Date().toISOString() }, receipt: { recipients: to, ...extra } } }] })
function store(messageId: string, raw: string | Buffer) {
  mkdirSync(join(DATA, 'inbound'), { recursive: true })
  writeFileSync(join(DATA, inboundKey(messageId)), raw)
}
async function send(raw: string | Buffer, to: string[], extra = {}) {
  const id = `ses-${++n}`
  store(id, raw)
  const e = event(id, to, extra)
  await inbound(e)
  return e
}
const messages = async (box: Box, address?: string) => readMessages(await listEntries(box, address))
const content = async (box: Box, address: string) => (await readContent((await listEntries(box, address))[0]!))!

beforeEach(async () => {
  rmSync(DATA, { recursive: true, force: true })
  await createAlias({ address: 'loja', service: 'Loja' })
  await createAlias({ address: 'velho', service: 'Velho' })
  await updateAlias('velho', { active: false })
})

describe('destino', () => {
  it('ativo guarda, fora do inventário vai para a área com prazo, desativado descarta', async () => {
    await send(plain, ['loja@nb.exemplo.com', 'estranho@nb.exemplo.com', 'velho@nb.exemplo.com'])
    expect(await messages('registered')).toMatchObject([{ address: 'loja', subject: 'Oi', from: { address: 'a@b.example' }, read: false, size: plain.length, unreadable: false, warning: null }])
    expect(await messages('unregistered')).toMatchObject([{ address: 'estranho', subject: 'Oi' }])
    expect((await listKeys('mail/')).length + (await listKeys('raw/')).length).toBe(2)
    expect(await listKeys('inbound/')).toEqual([])
    const unregistered = await listKeys('expiring/')
    expect(unregistered).toHaveLength(2)
  })

  it('só desativado: não sobra nada', async () => {
    await send(plain, ['VELHO@nb.exemplo.com'])
    expect((await listKeys('mail/')).concat(await listKeys('raw/'), await listKeys('expiring/'), await listKeys('inbound/'))).toEqual([])
  })

  it('vale o envelope, não o cabeçalho To; repetido e de outro domínio não contam', async () => {
    await send(`To: loja@nb.exemplo.com\n${plain}`, ['Curso@NB.exemplo.com', 'curso@nb.exemplo.com', 'loja@outro.com'])
    expect(await messages('registered')).toEqual([])
    expect((await messages('unregistered')).map(m => m.address)).toEqual(['curso'])
  })

  it('endereço com caracteres estranhos não sai da pasta', async () => {
    for (const address of ['../../config/aliases', '"a b/c"', 'a%2Fb', '..']) await send(plain, [`${address}@nb.exemplo.com`])
    expect((await messages('unregistered')).map(m => m.address).sort()).toEqual(['"a b/c"', '..', '../../config/aliases', 'a%2fb'])
    expect(await listKeys('config/')).toEqual(['config/aliases.json'])
  })
})

describe('repetição e falhas', () => {
  it('evento repetido, em sequência ou junto, não duplica', async () => {
    const e = await send(plain, ['loja@nb.exemplo.com', 'x@nb.exemplo.com'])
    await inbound(e) // original já apagado
    store(e.Records[0]!.ses.mail.messageId, plain) // como se a primeira tentativa tivesse parado antes de apagar
    await Promise.all([inbound(e), inbound(e)])
    expect(await messages('registered')).toHaveLength(1)
    expect(await messages('unregistered')).toHaveLength(1)
  })

  it('sem original: avisa e segue', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    await inbound(event('sumiu', ['loja@nb.exemplo.com']))
    expect(warn).toHaveBeenCalledWith('[recebimento] sem original:', 'sumiu')
    warn.mockRestore()
    expect(await messages('registered')).toEqual([])
  })

  it('malformado não trava nem some', async () => {
    const nested = Array.from({ length: 80 }, (_, i) => `Content-Type: multipart/mixed; boundary="b${i}"\n\n--b${i}\n`).join('')
    for (const raw of ['', '\0\xff\xfe lixo', 'Subject', Buffer.from([0, 255, 254, 13, 10]), nested]) await send(raw, ['loja@nb.exemplo.com'])
    const all = await messages('registered')
    expect(all).toHaveLength(5)
    expect(all.filter(m => m.unreadable)).toHaveLength(1)
    for (const e of await listEntries('registered')) expect(await readContent(e)).toMatchObject({ html: expect.any(String), text: expect.any(String) })
  })

  it('enorme: lê o começo e guarda o tamanho real', async () => {
    const big = `From: a@b.example\nSubject: Grande\nContent-Type: multipart/mixed; boundary="m"\n\n--m\n\nCorpo\n--m\nContent-Disposition: attachment; filename="video.bin"\nContent-Transfer-Encoding: base64\n\n${`${'QUJD'.repeat(19)}\n`.repeat(200_000)}--m--\n`
    await send(big, ['loja@nb.exemplo.com'])
    expect(await messages('registered')).toMatchObject([{ subject: 'Grande', size: big.length, attachments: [{ name: 'video.bin' }] }])
    expect((await content('registered', 'loja')).text.trim()).toBe('Corpo')
  })

  it('o log não leva remetente, endereço, assunto nem conteúdo', async () => {
    const log = vi.mocked(console.log)
    log.mockClear()
    await send(sample('confirmacao'), ['loja@nb.exemplo.com', 'segredo@nb.exemplo.com'])
    expect(log).toHaveBeenCalledOnce()
    expect(log.mock.calls.join(' ')).not.toMatch(/loja|segredo|horizonte|482913|@/i)
  })
})

describe('conteúdo', () => {
  it('texto e HTML juntos, assunto codificado e imagem embutida', async () => {
    await send(sample('confirmacao'), ['loja@nb.exemplo.com'])
    expect(await messages('registered')).toMatchObject([{ subject: 'Confirme seu cadastro — código 482913', from: { name: 'Loja Horizonte' }, attachments: [] }])
    const body = await content('registered', 'loja')
    expect(body.text).toContain('Seu código é 482913')
    expect(body.html).toContain('cid:logo@loja')
    expect(body.inline['logo@loja']).toMatch(/^data:image\/png;base64,iVBOR/)
  })

  it('só texto e só HTML', async () => {
    await send(sample('texto'), ['a@nb.exemplo.com'])
    await send(sample('hostil'), ['b@nb.exemplo.com'])
    expect(await content('unregistered', 'a')).toMatchObject({ html: '', text: expect.stringContaining('às 19h') })
    expect((await content('unregistered', 'b')).html).toContain('<form')
  })

  it('codificações antigas e anexo', async () => {
    await send(sample('anexo'), ['loja@nb.exemplo.com'])
    expect(await messages('registered')).toMatchObject([{ from: { name: 'João da Conceição' }, subject: 'Sua nota fiscal nº 123', attachments: [{ name: 'nota.pdf', type: 'application/pdf', size: 15 }] }])
    expect((await content('registered', 'loja')).html).toContain('Olá, João. A nota está em anexo – não é')
  })

  it('aspas curvas, travessão e euro em windows-1252, no corpo e no assunto', async () => {
    await send(Buffer.from('Subject: =?windows-1252?Q?=93Oi=94_=96_=80?=\nContent-Type: text/plain; charset=windows-1252\n\n\x93a\x94 \x96 \x80', 'latin1'), ['loja@nb.exemplo.com'])
    expect((await messages('registered'))[0]!.subject).toBe('“Oi” – €')
    expect((await content('registered', 'loja')).text.trim()).toBe('“a” – €')
  })

  it('caracteres que disfarçam o remetente são tirados', async () => {
    await send(`From: "banco\u202Emoc.live" <x@y.example>\nSubject: a\u200Bb\n\n`, ['loja@nb.exemplo.com'])
    expect((await messages('registered'))[0]).toMatchObject({ from: { name: 'banco moc.live' }, subject: 'a b' })
  })

  it('aviso de vírus e de spam', async () => {
    await send(plain, ['loja@nb.exemplo.com'], { spamVerdict: { status: 'FAIL' }, virusVerdict: { status: 'PASS' } })
    await send(plain, ['x@nb.exemplo.com'], { spamVerdict: { status: 'FAIL' }, virusVerdict: { status: 'FAIL' } })
    expect((await messages('registered'))[0]!.warning).toBe('spam')
    expect((await messages('unregistered'))[0]!.warning).toBe('virus')
  })
})
