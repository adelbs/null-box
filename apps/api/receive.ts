// Simula a chegada de um e-mail nos dados locais, como o SES faria.
//   npm run receive -- caminho/arquivo.eml loja,curso [--dias 3]     (--dias: como se tivesse chegado há 3 dias)
//   npm run receive -- --exemplos                                    (cadastros e mensagens fictícios, de samples/)
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'

const DATA = (process.env.LOCAL_DATA_DIR ??= join(import.meta.dirname, 'data'))
process.env.MAIL_DOMAIN ??= 'nb.exemplo.com'
const { inbound, inboundKey } = await import('./src/mailbox/inbound.ts')
const { createAlias } = await import('./src/mailbox/aliases.ts')
const { HttpError } = await import('./src/platform/http.ts')

const { values, positionals } = parseArgs({ allowPositionals: true, options: { dias: { type: 'string', default: '0' }, exemplos: { type: 'boolean' } } })

async function deliver(file: string, addresses: string[], daysAgo: number) {
  const messageId = `local-${randomUUID()}`
  await mkdir(join(DATA, 'inbound'), { recursive: true })
  await writeFile(join(DATA, inboundKey(messageId)), await readFile(file))
  await inbound({ Records: [{ ses: {
    mail: { messageId, timestamp: new Date(Date.now() - daysAgo * 86_400_000).toISOString() },
    receipt: { recipients: addresses.map(a => `${a}@${process.env.MAIL_DOMAIN}`) },
  } }] })
}

if (values.exemplos) {
  const sample = (name: string) => join(import.meta.dirname, 'samples', `${name}.eml`)
  for (const [address, name, url, description] of [['loja', 'Loja Horizonte', 'loja-horizonte.example', 'Cupom de primeira compra'], ['curso', 'Escola de Idiomas', 'escola.example', ''], ['notas', 'Empresa do João', '', '']]) {
    await createAlias({ address, name, url, description }).catch(e => { if (!(e instanceof HttpError)) throw e }) // já existe
  }
  await deliver(sample('confirmacao'), ['loja'], 0)
  await deliver(sample('texto'), ['curso'], 0.2)
  await deliver(sample('anexo'), ['notas'], 1.3)
  await deliver(sample('confirmacao'), ['revista'], 2)
  await deliver(sample('hostil'), ['promo2026'], 5.5)
} else {
  const [file, addresses] = positionals
  if (!file || !addresses) { console.error('Uso: npm run receive -- arquivo.eml alias[,alias] [--dias n]   ou   npm run receive -- --exemplos'); process.exit(1) }
  await deliver(resolve(process.env.INIT_CWD ?? '.', file), addresses.split(','), Number(values.dias))
}
