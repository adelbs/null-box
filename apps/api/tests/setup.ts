// Cada arquivo de teste tem a própria pasta de dados, vazia. Nunca toca na AWS.
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { afterAll, vi } from 'vitest'

const dir = mkdtempSync(join(tmpdir(), 'nb-api-'))
process.env.LOCAL_DATA_DIR = dir
process.env.JWT_LOCAL_SECRET = 'segredo-de-teste-com-pelo-menos-32-caracteres'
process.env.MAIL_DOMAIN = 'nb.exemplo.com'
vi.spyOn(console, 'log').mockImplementation(() => {}) // o código de acesso sai no console em modo local
afterAll(() => rmSync(dir, { recursive: true, force: true }))
