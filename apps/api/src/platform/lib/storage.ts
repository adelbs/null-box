// Dados em arquivos: S3 em produção, pasta local (LOCAL_DATA_DIR) em dev e nos testes.
// Toda escrita é condicional: só grava se o arquivo não mudou desde a leitura. Por isso não existe gravação direta aqui.
import { S3Client, CopyObjectCommand, DeleteObjectCommand, GetObjectCommand, ListObjectsV2Command, PutObjectCommand } from '@aws-sdk/client-s3'
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { createHash, randomUUID } from 'node:crypto'
import { join, dirname, relative } from 'node:path'

let client: S3Client | undefined
const s3 = () => (client ??= new S3Client({}))
const bucket = () => {
  if (!process.env.DATA_BUCKET) throw new Error('DATA_BUCKET não configurado')
  return process.env.DATA_BUCKET
}

/** O arquivo mudou entre a leitura e a gravação, ou já existe na criação */
export class ConflictError extends Error {
  constructor(key: string) { super(`Arquivo alterado por outra requisição: ${key}`); this.name = 'ConflictError' }
}

function assertKey(key: string) {
  if (!key || key.startsWith('/') || key.split('/').includes('..')) throw new Error('Chave inválida')
}

const localEtag = (body: string) => createHash('sha256').update(body).digest('hex')
const localPath = (key: string) => join(process.env.LOCAL_DATA_DIR!, key)

export async function readText(key: string): Promise<{ body: string; etag: string } | null> {
  assertKey(key)
  try {
    if (process.env.LOCAL_DATA_DIR) {
      const body = readFileSync(localPath(key), 'utf-8')
      return { body, etag: localEtag(body) }
    }
    const res = await s3().send(new GetObjectCommand({ Bucket: bucket(), Key: key }))
    return { body: await res.Body!.transformToString(), etag: res.ETag! }
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT' || (e as Error).name === 'NoSuchKey') return null
    throw e
  }
}

/** Conteúdo cru, até o limite. size é o tamanho do arquivo inteiro. */
export async function readBytes(key: string, limit: number): Promise<{ bytes: Uint8Array; size: number } | null> {
  assertKey(key)
  try {
    if (process.env.LOCAL_DATA_DIR) {
      const file = readFileSync(localPath(key))
      return { bytes: new Uint8Array(file.subarray(0, limit)), size: file.length }
    }
    const res = await s3().send(new GetObjectCommand({ Bucket: bucket(), Key: key, Range: `bytes=0-${limit - 1}` }))
    return { bytes: await res.Body!.transformToByteArray(), size: Number(res.ContentRange?.split('/')[1] ?? res.ContentLength) }
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT' || (e as Error).name === 'NoSuchKey') return null
    if ((e as Error).name === 'InvalidRange') return { bytes: new Uint8Array(), size: 0 } // arquivo vazio
    throw e
  }
}

/** Copia sem passar pela memória. Só para conteúdo que nunca é editado. false = a origem não existe. */
export async function copyFile(from: string, to: string): Promise<boolean> {
  assertKey(from)
  assertKey(to)
  try {
    if (process.env.LOCAL_DATA_DIR) {
      mkdirSync(dirname(localPath(to)), { recursive: true })
      copyFileSync(localPath(from), localPath(to))
    } else {
      await s3().send(new CopyObjectCommand({ Bucket: bucket(), Key: to, CopySource: `${bucket()}/${from.split('/').map(encodeURIComponent).join('/')}` }))
    }
    return true
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT' || (e as Error).name === 'NoSuchKey') return false
    throw e
  }
}

/** Excluir o que não existe não é erro. No S3, a versão antiga ainda fica pelo prazo do bucket. */
export async function deleteFile(key: string): Promise<void> {
  assertKey(key)
  if (process.env.LOCAL_DATA_DIR) return rmSync(localPath(key), { force: true })
  await s3().send(new DeleteObjectCommand({ Bucket: bucket(), Key: key }))
}

/** Todas as chaves que começam com o prefixo, que é uma pasta terminada em "/" */
export async function listKeys(prefix: string): Promise<string[]> {
  assertKey(prefix)
  if (process.env.LOCAL_DATA_DIR) {
    if (!existsSync(localPath(prefix))) return []
    return readdirSync(localPath(prefix), { recursive: true, withFileTypes: true })
      .filter(f => f.isFile() && !f.name.endsWith('.tmp'))
      .map(f => relative(process.env.LOCAL_DATA_DIR!, join(f.parentPath, f.name)))
  }
  const keys: string[] = []
  let token: string | undefined
  do {
    const page = await s3().send(new ListObjectsV2Command({ Bucket: bucket(), Prefix: prefix, ContinuationToken: token }))
    keys.push(...(page.Contents ?? []).map(o => o.Key!))
    token = page.NextContinuationToken
  } while (token)
  return keys
}

/** etag da leitura = só grava se o arquivo ainda for o mesmo; null = só cria, sem sobrescrever */
export async function writeTextIf(key: string, body: string, etag: string | null, contentType = 'text/plain; charset=utf-8'): Promise<void> {
  assertKey(key)
  if (process.env.LOCAL_DATA_DIR) return writeLocalIf(key, body, etag)
  try {
    await s3().send(new PutObjectCommand({
      Bucket: bucket(), Key: key, Body: body, ContentType: contentType,
      ...(etag === null ? { IfNoneMatch: '*' } : { IfMatch: etag }),
    }))
  } catch (e) {
    // 412: mudou ou já existe; 409: outra gravação em andamento; 404 com If-Match: excluído
    const status = (e as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode
    if (status === 412 || status === 409 || (status === 404 && etag !== null && (e as Error).name === 'NoSuchKey')) throw new ConflictError(key)
    throw e
  }
}

// Síncrono de propósito: conferir e gravar sem interrupção, como o S3 faz
function writeLocalIf(key: string, body: string, etag: string | null) {
  const path = localPath(key)
  let current: string | null = null
  try { current = localEtag(readFileSync(path, 'utf-8')) } catch (e) { if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e }
  if (current !== etag) throw new ConflictError(key)
  mkdirSync(dirname(path), { recursive: true })
  const temp = `${path}.${randomUUID()}.tmp`
  writeFileSync(temp, body)
  renameSync(temp, path)
}

export async function readJson<T>(key: string): Promise<T | null> {
  const file = await readText(key)
  return file && JSON.parse(file.body) as T
}

export const writeJsonIf = (key: string, data: unknown, etag: string | null) =>
  writeTextIf(key, JSON.stringify(data, null, 2), etag, 'application/json')

/** Retorno de mutate que indica "nada mudou, não gravar" */
export const NO_CHANGE: unique symbol = Symbol('NO_CHANGE')

const MAX_TRIES = 8
const queues = new Map<string, Promise<unknown>>()

// Dentro da mesma instância, uma alteração por vez em cada arquivo: evita conflitos à toa
function inOrder<T>(key: string, task: () => Promise<T>): Promise<T> {
  const current = (queues.get(key) ?? Promise.resolve()).catch(() => {}).then(task)
  queues.set(key, current)
  const clean = () => { if (queues.get(key) === current) queues.delete(key) }
  current.then(clean, clean)
  return current
}

/**
 * Lê, altera e grava, recomeçando se outra requisição gravou no meio. mutate pode rodar mais de uma vez: só altera o
 * objeto recebido (e-mail e outras gravações ficam fora). Devolve o que mutate devolver; null com NO_CHANGE;
 * undefined se o arquivo não existe.
 */
export function updateJson<T, R>(key: string, mutate: (data: T) => R | typeof NO_CHANGE): Promise<R | null | undefined> {
  return inOrder(key, async () => {
    for (let attempt = 1; ; attempt++) {
      const file = await readText(key)
      if (!file) return undefined
      const data = JSON.parse(file.body) as T
      const result = mutate(data)
      if (result === NO_CHANGE) return null
      try {
        await writeJsonIf(key, data, file.etag)
        return result as R
      } catch (e) {
        if (!(e instanceof ConflictError) || attempt >= MAX_TRIES) throw e
        await new Promise(resolve => setTimeout(resolve, 15 * attempt + Math.random() * 25))
      }
    }
  })
}
