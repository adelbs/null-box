// Login sem senha: código de 6 dígitos por e-mail, trocado por um JWT de 30 dias ligado à sessão do aparelho.
// Nenhuma resposta revela se o e-mail existe.
import { json, parseBody, type ApiEvent } from '../http.ts'
import { readUser, updateUser, normalizeEmail, NO_CHANGE, type User } from '../lib/users.ts'
import { sendOtp } from '../lib/email.ts'
import { signToken } from '../lib/jwt.ts'
import { createSession } from '../lib/sessions.ts'
import { codeMatches, countFailure, COOLDOWN_SECONDS, generateCode, isLocked, isWaiting, newOtp } from '../lib/otp.ts'

const REFUSED = 'Código inválido ou expirado. Depois de 3 erros, espere 10 minutos e peça outro código.'

// Só no ambiente local. Exige também LOCAL_DATA_DIR: nunca vale na AWS.
const skipCooldown = () => !!process.env.LOCAL_DATA_DIR && process.env.OTP_SKIP_COOLDOWN === 'true'

// POST /auth/request-otp { email }: sempre a mesma resposta, mesmo bloqueado, em espera ou com falha no envio
export async function requestOtp(event: ApiEvent) {
  const email = normalizeEmail(parseBody<{ email: string }>(event).email)
  if (email) {
    // Só o nome do erro: a mensagem do SES traz o e-mail da pessoa
    await issueCode(email).catch((e: Error) => console.error('[otp] código não enviado:', e.name))
  }
  return json(200, { message: 'Se o e-mail estiver cadastrado, o código foi enviado.', resendCooldownSeconds: COOLDOWN_SECONDS })
}

async function issueCode(email: string) {
  const code = generateCode()
  const otp = newOtp(code)
  const issued = await updateUser(email, user => {
    if (isLocked(user.otpAttempts) || (isWaiting(user.otp) && !skipCooldown())) return NO_CHANGE
    user.otp = otp
    return true
  })
  if (!issued) return
  try {
    await sendOtp(email, code)
  } catch (e) {
    // Código que não chegou não pode segurar o próximo pedido
    await updateUser(email, user => {
      if (user.otp?.hash !== otp.hash) return NO_CHANGE
      user.otp = null
      return true
    })
    throw e
  }
}

// POST /auth/verify-otp { email, code, installed? } → { token, user }
export async function verifyOtp(event: ApiEvent) {
  const body = parseBody<{ email: string; code: string; installed: boolean }>(event)
  const email = normalizeEmail(body.email)
  const code = String(body.code ?? '').trim()
  const refused = json(401, { message: REFUSED })
  if (!email || !code || !(await readUser(email))) return refused

  // Só chega a falhar com e-mail cadastrado (ex.: conflitos demais na gravação): também recebe a resposta única
  const login = await updateUser(email, user => tryLogin(user, code, { userAgent: event.headers['user-agent'], installed: body.installed === true }))
    .catch((e: Error) => { console.error('[otp] falha ao conferir:', e.name); return null })
  if (!login?.sid) return refused

  const token = await signToken({ email, name: login.name, sid: login.sid })
  return json(200, { token, user: { email, name: login.name } })
}

// Conferir o código, contar o erro e criar a sessão acontecem na mesma escrita condicional: de várias tentativas em
// paralelo, uma grava por vez, e as outras recomeçam já com o contador novo.
function tryLogin(user: User, code: string, device: { userAgent?: string; installed: boolean }) {
  const now = Date.now()
  if (isLocked(user.otpAttempts, now) || !user.otp || now > Date.parse(user.otp.expiresAt)) return NO_CHANGE
  if (!codeMatches(user.otp, code)) {
    user.otpAttempts = countFailure(user.otpAttempts, now)
    if (user.otpAttempts.lockedAt) user.otp = null // depois do bloqueio é preciso pedir outro código
    return { sid: null, name: '' }
  }
  user.otp = null
  user.otpAttempts = { count: 0, lastFailedAt: null, lockedAt: null }
  user.lastLoginAt = new Date(now).toISOString()
  return { sid: createSession(user, device, new Date(now)).id, name: user.name }
}
