// Versão calculada e travas do deploy, num repositório temporário. npm, aws e sam são trocados por comandos falsos.
import { test, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { execSync, spawnSync } from 'node:child_process'
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { getVersion } from '../scripts/version.mjs'

let base, repo
const git = cmd => execSync(`git ${cmd}`, { cwd: repo, encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
const versao = v => writeFileSync(join(repo, 'app.config.json'), JSON.stringify({ version: v }))
const commit = msg => { writeFileSync(join(repo, 'x.txt'), msg + Math.random()); git('add -A'); git(`commit -qm "${msg}"`) }
const comandos = () => existsSync(join(base, 'log')) ? readFileSync(join(base, 'log'), 'utf-8') : ''
const deploy = (args, env = {}) => {
  const r = spawnSync('node', ['scripts/deploy.mjs', ...args], { cwd: repo, encoding: 'utf-8', env: { ...process.env, FALHA: 'nenhuma', BACKLOG_SCRIPT: join(base, 'nao-existe.mjs'), PATH: `${base}/bin:${process.env.PATH}`, ...env } })
  return { ok: r.status === 0, saida: r.stdout + r.stderr }
}

beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), 'nb-deploy-'))
  repo = join(base, 'repo')
  mkdirSync(join(repo, 'infra'), { recursive: true }); mkdirSync(join(base, 'bin'))
  writeFileSync(join(repo, 'infra/template.yaml'), '')
  for (const c of ['npm', 'aws', 'sam']) {
    writeFileSync(join(base, 'bin', c), `#!/bin/sh\necho "${c} $*" >> "${base}/log"\ncase "${c} $*" in "$FALHA"*) exit 1;; *describe-stacks*) echo '[{"OutputKey":"AppBucketName","OutputValue":"bucket"},{"OutputKey":"DistributionId","OutputValue":"D1"}]';; esac\nexit 0\n`)
    chmodSync(join(base, 'bin', c), 0o755)
  }
  cpSync(join(import.meta.dirname, '../scripts'), join(repo, 'scripts'), { recursive: true })
  git('init -qb main'); git('config user.email t@t'); git('config user.name t'); git('config commit.gpgsign false'); git('config tag.gpgsign false')
  versao('0.1'); commit('inicial')
})
afterEach(() => rmSync(base, { recursive: true, force: true }))

test('versão: z conta os commits desde a mudança de x.y, e -dev marca alterações não commitadas', () => {
  assert.equal(getVersion(repo), '0.1.0')
  commit('a'); commit('b')
  assert.equal(getVersion(repo), '0.1.2')
  git('checkout -qb outra'); commit('c'); commit('d'); git('checkout -q main'); git('merge -q --no-ff outra -m merge')
  assert.equal(getVersion(repo), '0.1.3')
  versao('0.2'); assert.equal(getVersion(repo), '0.2.0-dev')
  commit('sobe y'); assert.equal(getVersion(repo), '0.2.0')
  versao('0.2.0'); assert.throws(() => getVersion(repo), /deve ser "x\.y"/)
})

test('deploy recusa alterações não commitadas e outra branch, sem chamar nada', () => {
  writeFileSync(join(repo, 'x.txt'), 'mudou')
  assert.match(deploy(['web']).saida, /não commitadas/)
  git('checkout -q x.txt'); git('checkout -qb outra')
  assert.match(deploy(['web']).saida, /main/)
  assert.equal(comandos(), '')
})

test('testes, tipos ou publicação com falha: para ali e não cria tag', () => {
  for (const [falha, nuncaChamado] of [['npm test', /typecheck|aws|sam/], ['npm run typecheck', /aws|sam/], ['sam deploy', /aws/], ['aws s3 sync', /create-invalidation/]]) {
    rmSync(join(base, 'log'), { force: true })
    assert.equal(deploy(['infra', 'web'], { FALHA: falha }).ok, false, falha)
    assert.doesNotMatch(comandos(), nuncaChamado)
    assert.equal(git('tag'), '')
  }
})

test('publica e cria a tag com as notas do pacote; repetir no mesmo commit mantém a tag', () => {
  writeFileSync(join(base, 'notas.mjs'), "console.log(process.argv[2] === 'notas' && process.argv[4] === '0.1.0' ? '- Primeira novidade' : '')")
  const env = { BACKLOG_SCRIPT: join(base, 'notas.mjs') }
  const r = deploy(['infra', 'web'], env)
  assert.ok(r.ok, r.saida)
  assert.match(git('tag -l --format="%(contents)" v0.1.0'), /^v0\.1\.0\n\n- Primeira novidade\s*$/)
  assert.doesNotMatch(comandos().match(/.*s3 sync apps\/web\/dist\/assets.*/)[0], /--delete/)
  assert.ok(deploy(['web'], env).ok)
})

test('sem pacote, as notas são os commits; --conferir não publica', () => {
  commit('corrige o menu')
  assert.match(deploy(['web', '--conferir']).saida, /Pronto para publicar v0\.1\.1/)
  assert.doesNotMatch(comandos(), /aws|sam/)
  assert.equal(git('tag'), '')
  assert.ok(deploy(['web']).ok)
  assert.match(git('tag -l --format="%(contents)" v0.1.1'), /corrige o menu/)
})
