import type { Route } from '../platform/dispatch.ts'

const h = (name: keyof typeof import('./handlers.ts')) => () => import('./handlers.ts').then(m => m[name])

export const mailboxRoutes: Route[] = [
  { method: 'GET',  path: '/aliases', load: h('listAliases') },
  { method: 'POST', path: '/aliases', load: h('postAlias') },
  { method: 'PUT',  path: '/aliases/:address', load: h('putAlias') },
]
