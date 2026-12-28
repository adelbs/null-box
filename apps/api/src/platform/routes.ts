// Rotas que todo projeto tem: saúde, login e aparelhos conectados.
import type { Route } from './dispatch.ts'
import { json } from './http.ts'
import { APP_VERSION } from './lib/version.ts'

export const platformRoutes: Route[] = [
  { method: 'GET',    path: '/health', public: true, load: () => () => json(200, { ok: true, version: APP_VERSION }) },
  { method: 'POST',   path: '/auth/request-otp', public: true, load: () => import('./handlers/otp.ts').then(m => m.requestOtp) },
  { method: 'POST',   path: '/auth/verify-otp',  public: true, load: () => import('./handlers/otp.ts').then(m => m.verifyOtp) },
  { method: 'GET',    path: '/auth/me',                     load: () => import('./handlers/sessions.ts').then(m => m.me) },
  { method: 'GET',    path: '/auth/sessions',               load: () => import('./handlers/sessions.ts').then(m => m.list) },
  { method: 'POST',   path: '/auth/sessions/logout-others', load: () => import('./handlers/sessions.ts').then(m => m.logoutOthers) },
  { method: 'DELETE', path: '/auth/sessions/:id',           load: () => import('./handlers/sessions.ts').then(m => m.revoke) },
  { method: 'GET',    path: '/auth/tokens',                 load: () => import('./handlers/tokens.ts').then(m => m.list) },
  { method: 'POST',   path: '/auth/tokens',                 load: () => import('./handlers/tokens.ts').then(m => m.create) },
  { method: 'DELETE', path: '/auth/tokens/:id',             load: () => import('./handlers/tokens.ts').then(m => m.revoke) },
  { method: 'POST',   path: '/auth/logout',                 load: () => import('./handlers/sessions.ts').then(m => m.logout) },
]
