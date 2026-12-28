// Cria o usuário local em apps/api/data. Uso: npm run seed [-- voce@exemplo.com]
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { newUser } from '../../scripts/new-user.mjs'

const user = newUser(process.argv[2] ?? 'dev@null-box.local')
const dir = join(import.meta.dirname, 'data/config/users')
await mkdir(dir, { recursive: true })
try {
  await writeFile(join(dir, `${user.email}.json`), JSON.stringify(user, null, 2), { flag: 'wx' })
  console.log(`Usuário local criado: ${user.email}`)
} catch (e) {
  if (e.code !== 'EEXIST') throw e
  console.log(`Usuário local já existe: ${user.email}`)
}
