// API local: o mesmo roteador da Lambda, com os dados em apps/api/data e o código de acesso no terminal.
// O Vite (apps/web) encaminha /api para cá: mesma origem, como o CloudFront em produção.
import { createServer } from 'node:http'
import { join } from 'node:path'
import { getVersion } from '../../scripts/version.mjs'

process.env.LOCAL_DATA_DIR ??= join(import.meta.dirname, 'data')
process.env.JWT_LOCAL_SECRET ??= 'dev-secret-local-com-pelo-menos-32-caracteres'
process.env.OTP_SKIP_COOLDOWN ??= 'true' // só o hash fica guardado: pedir de novo mostra outro código no terminal
process.env.MAIL_DOMAIN ??= 'nb.exemplo.com'
process.env.APP_VERSION = getVersion()

const { dispatch } = await import('./src/router.ts')
const { lowerHeaders } = await import('./src/platform/http.ts')
const PORT = Number(process.env.API_PORT ?? 3154) // não usa PORT: ferramentas de preview definem PORT para o Vite

createServer(async (req, res) => {
  const chunks: Buffer[] = []
  for await (const c of req) chunks.push(c as Buffer)
  const url = new URL(req.url ?? '/', 'http://localhost')
  const result = await dispatch({
    method: req.method ?? 'GET',
    path: url.pathname,
    headers: lowerHeaders(req.headers),
    query: Object.fromEntries(url.searchParams),
    rawBody: chunks.length ? Buffer.concat(chunks).toString('utf-8') : null,
  })
  res.writeHead(result.statusCode, result.headers).end(result.body)
}).listen(PORT, '127.0.0.1', () => console.log(`API local em http://localhost:${PORT} · versão ${process.env.APP_VERSION}`))
