// JWT HS256 de 30 dias. Em dev a chave é JWT_LOCAL_SECRET; em produção, SecureString no SSM (npm run deploy:secret).
import { SignJWT, jwtVerify } from 'jose'
import { getSecret } from './secrets.ts'

export interface TokenPayload { email: string; name: string; sid: string }

async function key(): Promise<Uint8Array> {
  const secret = process.env.JWT_LOCAL_SECRET ?? await getSecret(process.env.JWT_SECRET_PARAM ?? '')
  if (secret.length < 32) throw new Error('Chave do JWT não configurada')
  return new TextEncoder().encode(secret)
}

export async function signToken(payload: TokenPayload): Promise<string> {
  return new SignJWT({ ...payload }).setProtectedHeader({ alg: 'HS256' }).setIssuedAt().setExpirationTime('30d').sign(await key())
}

/** null = token inválido ou vencido. Falha ao ler a chave é erro do servidor (500), nunca "sessão encerrada". */
export async function verifyToken(token: string): Promise<TokenPayload | null> {
  const secret = await key()
  try {
    const { payload } = await jwtVerify(token, secret, { algorithms: ['HS256'] })
    return typeof payload.email === 'string' && typeof payload.sid === 'string' ? payload as unknown as TokenPayload : null
  } catch {
    return null
  }
}
