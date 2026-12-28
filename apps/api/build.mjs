// Gera dist/lambda.mjs. O AWS SDK vai no pacote: a versão que roda é a testada.
import { build } from 'esbuild'
import { rm } from 'node:fs/promises'
import { getVersion } from '../../scripts/version.mjs'

const version = getVersion()
await rm('dist', { recursive: true, force: true })
await build({
  entryPoints: ['src/lambda.ts'],
  outfile: 'dist/lambda.mjs',
  bundle: true,
  minify: true,
  platform: 'node',
  target: 'node24',
  format: 'esm',
  mainFields: ['module', 'main'],
  // Dependências CommonJS do SDK ainda usam require()
  banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
  define: { __APP_VERSION__: JSON.stringify(version) },
})
console.log(`API: dist/lambda.mjs, versão ${version}`)
