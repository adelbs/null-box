// Segredos no SSM Parameter Store, guardados em memória enquanto a Lambda estiver quente.
import { SSMClient, GetParameterCommand } from '@aws-sdk/client-ssm'

let client: SSMClient | undefined
const cache = new Map<string, string>()

export async function getSecret(name: string): Promise<string> {
  const hit = cache.get(name)
  if (hit) return hit
  client ??= new SSMClient({})
  const { Parameter } = await client.send(new GetParameterCommand({ Name: name, WithDecryption: true }))
  const value = Parameter?.Value
  if (!value) throw new Error(`Segredo vazio: ${name}`)
  cache.set(name, value)
  return value
}
