// Formato inicial do arquivo de um usuário (config/users/{email}.json). Usado pelo seed local e por add-user.mjs.
export function newUser(rawEmail, name) {
  const email = String(rawEmail ?? '').trim().toLowerCase()
  if (!/^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(email) || email.includes('..')) throw new Error(`E-mail inválido: "${rawEmail ?? ''}"`)
  return {
    email,
    name: name || email.split('@')[0],
    createdAt: new Date().toISOString(),
    lastLoginAt: null,
    otp: null,
    otpAttempts: { count: 0, lastFailedAt: null, lockedAt: null },
    sessions: [],
  }
}
