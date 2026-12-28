// O que precisa estar igual em dois lugares: rotas e documentação, política de segurança no app e no CloudFront.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { routes, dispatch } from '../../src/router.ts'
import { matchRoute, stripApiPrefix } from '../../src/platform/dispatch.ts'
import { createLambda } from '../../src/platform/lambda.ts'
import { call } from '../helpers.ts'
import { CSP } from '../../../web/csp.ts'

const file = (path: string) => readFileSync(join(import.meta.dirname, '../../../..', path), 'utf-8')

describe('rotas', () => {
  it('iguais às de docs/api.md, inclusive quais são públicas', () => {
    const documented = [...file('docs/api.md').matchAll(/^\| `(GET|POST|PUT|PATCH|DELETE) (\/\S*)` \| (sim|não) \|/gm)].map(m => `${m[1]} ${m[2]} ${m[3]}`)
    expect(documented.sort()).toEqual(routes.map(r => `${r.method} ${r.path} ${r.public ? 'não' : 'sim'}`).sort())
  })

  it('toda rota não pública responde 401 sem login', async () => {
    for (const r of routes.filter(r => !r.public)) expect((await call(r.method, `/api${r.path.replace(/:\w+/g, 'x')}`)).status, r.path).toBe(401)
  })

  it('prefixo, parâmetros e rota inexistente', async () => {
    expect(stripApiPrefix('/api/a')).toBe('/a')
    expect(stripApiPrefix('/apis/x')).toBe('/apis/x')
    expect(matchRoute(routes, 'DELETE', '/auth/sessions/a%20b')?.params).toEqual({ id: 'a b' })
    expect((await call('DELETE', '/api/auth/sessions/%E0%A4%A')).status).toBe(404)
    expect((await call('GET', '/api/nada')).status).toBe(404)
  })

  it('evento da AWS, inclusive corpo em base64', async () => {
    const handler = createLambda(dispatch)
    const event = (method: string, rawPath: string, body?: string) => ({ rawPath, requestContext: { http: { method } }, body, isBase64Encoded: !!body })
    const health = await handler(event('GET', '/api/health'))
    expect(JSON.parse(health.body)).toEqual({ ok: true, version: 'dev' })
    expect(health.headers).toMatchObject({ 'X-App-Version': 'dev', 'Cache-Control': 'no-store' })
    expect((await handler(event('POST', '/api/auth/request-otp', Buffer.from('{"email":"x@y.com"}').toString('base64')))).statusCode).toBe(200)
  })
})

it('infra/template.yaml usa a mesma Content-Security-Policy de apps/web/csp.ts', () => {
  expect(file('infra/template.yaml').match(/ContentSecurityPolicy: "([^"]+)"/)?.[1]).toBe(CSP)
})

it('CLAUDE.md até 250 linhas', () => {
  expect(file('CLAUDE.md').trimEnd().split('\n').length).toBeLessThanOrEqual(250)
})
