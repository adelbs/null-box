// Uma sessão por aparelho: o JWT leva o id dela (sid) e só vale enquanto ela existir no arquivo do usuário.
import { randomUUID } from 'node:crypto'
import type { Session, User } from './users.ts'

export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000 // igual à validade do JWT
export const TOUCH_INTERVAL_MS = 5 * 60 * 1000 // "último acesso" gravado no máximo a cada 5 min

const pick = (ua: string, options: [RegExp, string][]) => options.find(([re]) => re.test(ua))?.[1]

export function deviceLabel(ua = '', installed = false): string {
  const os = pick(ua, [[/iPhone/, 'iPhone'], [/iPad/, 'iPad'], [/Android/, 'Android'], [/Windows/, 'Windows'], [/Mac OS X|Macintosh/, 'Mac'], [/Linux/, 'Linux']])
  const browser = pick(ua, [[/Edg\//, 'Edge'], [/SamsungBrowser/, 'Samsung Internet'], [/Firefox\/|FxiOS/, 'Firefox'], [/Chrome\/|CriOS/, 'Chrome'], [/Safari\//, 'Safari']])
  const base = browser && os ? `${browser} no ${os}` : (os ?? browser ?? 'Aparelho desconhecido')
  return installed ? `${base} (app instalado)` : base
}

export const activeSessions = (user: User, now = Date.now()) => user.sessions.filter(s => now - Date.parse(s.createdAt) < SESSION_TTL_MS)

export function createSession(user: User, device: { userAgent?: string; installed?: boolean }, now = new Date()): Session {
  const session = { id: randomUUID(), device: deviceLabel(device.userAgent, device.installed), createdAt: now.toISOString(), lastSeenAt: now.toISOString() }
  user.sessions = [...activeSessions(user, now.getTime()), session]
  return session
}

export function revokeSessions(user: User, match: (session: Session) => boolean) {
  user.sessions = activeSessions(user).filter(s => !match(s))
}
