// Versão no formato x.y.z, única para o projeto inteiro.
// - x.y: definidos à mão em app.config.json ("version": "x.y").
//     y = funcionalidade nova; x = mudança arquitetural ou grande.
// - z: calculado — número de commits na main (first-parent) desde o commit em que x.y mudou pela última vez.
//     Cresce a cada push e volta a 0 sozinho quando x ou y mudam. Não é gravado em arquivo.
// - Sufixo "-dev" quando o build é feito com alterações não commitadas (versão não corresponde a um commit).
// Uso: node scripts/version.mjs  → imprime a versão
import { readFileSync } from 'node:fs'
import { execSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const CONFIG = 'app.config.json'

function git(cmd, cwd) {
  try { return execSync(`git ${cmd}`, { cwd, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() }
  catch { return '' }
}

// root: pasta do repositório (parâmetro existe para os testes)
export function getVersion(root = ROOT) {
  const { version } = JSON.parse(readFileSync(join(root, CONFIG), 'utf-8'))
  if (!/^\d+\.\d+$/.test(version)) throw new Error(`${CONFIG}: "version" deve ser "x.y" (ex. "0.1"), recebido "${version}"`)

  // Commit em que x.y passou a ter o valor atual: percorre (do mais novo ao mais antigo) os commits que
  // tocaram o arquivo enquanto o valor de "version" for igual ao atual. Compara o valor, não o texto —
  // reformatar o arquivo ou mudar outro campo não zera z.
  let base = ''
  for (const sha of git(`log --first-parent --format=%H -- ${CONFIG}`, root).split('\n').filter(Boolean)) {
    let atCommit
    try { atCommit = JSON.parse(git(`show ${sha}:${CONFIG}`, root)).version } catch { break }
    if (atCommit !== version) break
    base = sha
  }
  const patch = base ? Number(git(`rev-list --count --first-parent ${base}..HEAD`, root)) || 0 : 0
  const dirty = git('status --porcelain', root) !== ''

  return `${version}.${patch}${dirty ? '-dev' : ''}`
}

if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(getVersion())
