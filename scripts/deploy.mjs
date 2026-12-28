// Publica o app e cria a tag da versão.
// Uso: npm run deploy (API e site) | npm run deploy:infra | npm run deploy:web
//      acrescente "-- --conferir" para só rodar as travas, sem publicar.
// 1. recusa alterações não commitadas e branch diferente da main  2. testes e tipos
// 3. publica                                                       4. tag anotada vX.Y.Z com as release notes
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { getVersion } from './version.mjs'

const ROOT = join(import.meta.dirname, '..')
const REGION = 'us-east-1'
const STACK = 'nb-app'
const PROJECT = 'null-box' // no backlog
const BACKLOG = process.env.BACKLOG_SCRIPT ?? '' // de onde saem as release notes; vazio = dos commits
process.env.AWS_PROFILE ??= 'nb-deploy'

const run = (cmd, ...args) => execFileSync(cmd, args, { cwd: ROOT, stdio: 'inherit' })
const read = (cmd, ...args) => execFileSync(cmd, args, { cwd: ROOT, encoding: 'utf-8' }).trim()
const stop = message => { console.error(`✗ ${message}`); process.exit(1) }

const args = process.argv.slice(2)
const checkOnly = args.includes('--conferir')
const targets = args.filter(a => !a.startsWith('--'))
if (!targets.length || targets.some(t => t !== 'infra' && t !== 'web')) stop('Uso: node scripts/deploy.mjs infra e/ou web [--conferir]')

if (read('git', 'status', '--porcelain')) stop('Há alterações não commitadas. Faça o commit antes de publicar.')
if (read('git', 'branch', '--show-current') !== 'main') stop('A publicação é feita só a partir da main.')

const version = getVersion()
const tag = `v${version}`
const tagged = read('git', 'tag', '--list', tag) !== ''
if (tagged && read('git', 'rev-list', '-n1', tag) !== read('git', 'rev-parse', 'HEAD')) stop(`A tag ${tag} já existe em outro commit. Confira a versão em app.config.json.`)

run('npm', 'test')
run('npm', 'run', 'typecheck')
if (read('git', 'status', '--porcelain')) stop('Os testes alteraram arquivos do projeto.')
if (checkOnly) { console.log(`✓ Pronto para publicar ${tag}`); process.exit() }

if (targets.includes('infra')) {
  run('npm', 'run', 'build', '--workspace=apps/api')
  execFileSync('sam', ['deploy'], { cwd: join(ROOT, 'infra'), stdio: 'inherit' })
}
if (targets.includes('web')) publishWeb()

if (!tagged) run('git', 'tag', '-a', tag, '-m', `${tag}\n\n${releaseNotes()}`)
console.log(`✓ ${tag} publicada. A tag está só neste computador; para enviá-la: git push origin ${tag}`)

function publishWeb() {
  const outputs = Object.fromEntries(JSON.parse(read('aws', 'cloudformation', 'describe-stacks', '--region', REGION, '--stack-name', STACK, '--query', 'Stacks[0].Outputs', '--output', 'json')).map(o => [o.OutputKey, o.OutputValue]))
  const bucket = `s3://${outputs.AppBucketName}`
  run('npm', 'run', 'build', '--workspace=apps/web')
  // assets/ tem hash no nome: vai antes e fica para sempre em cache. Os antigos não são apagados, porque quem está com
  // o app aberto ainda pode pedir um deles.
  run('aws', 's3', 'sync', 'apps/web/dist/assets', `${bucket}/assets`, '--cache-control', 'public, max-age=31536000, immutable')
  run('aws', 's3', 'sync', 'apps/web/dist', bucket, '--delete', '--exclude', 'assets/*', '--cache-control', 'no-cache')
  run('aws', 'cloudfront', 'create-invalidation', '--distribution-id', outputs.DistributionId, '--paths', '/*', '--query', 'Invalidation.Id', '--output', 'text')
}

// Release notes do pacote de backlog desta versão; sem pacote, os commits desde a última tag
function releaseNotes() {
  try {
    const notes = BACKLOG && read('node', BACKLOG, 'notas', PROJECT, version)
    if (notes) return notes.replace(/^#+ */gm, '')
  } catch { console.warn('Backlog fora do ar: a tag leva a lista de commits.') }
  let since = []
  try { since = [`${execFileSync('git', ['describe', '--tags', '--abbrev=0'], { cwd: ROOT, encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()}..HEAD`] } catch { /* primeira tag */ }
  return read('git', 'log', '--first-parent', '--format=- %s', '-n', '50', ...since)
}
