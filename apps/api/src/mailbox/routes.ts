import type { Route } from '../platform/dispatch.ts'

const h = (name: keyof typeof import('./handlers.ts')) => () => import('./handlers.ts').then(m => m[name])

export const mailboxRoutes: Route[] = [
  { method: 'GET',  path: '/aliases', load: h('listAliases') },
  { method: 'POST', path: '/aliases', load: h('postAlias') },
  { method: 'PUT',  path: '/aliases/:address', load: h('putAlias') },
  { method: 'DELETE', path: '/aliases/:address', load: h('deleteAlias') },
  { method: 'GET',  path: '/messages', load: h('listMessages') },
  { method: 'GET',  path: '/messages/:box/:address/:id', load: h('getMessage') },
  { method: 'POST', path: '/messages/:box/:address/:id/read', load: h('readOne') },
  { method: 'DELETE', path: '/messages/:box/:address/:id', load: h('removeMessage') },
  { method: 'GET',  path: '/unregistered', load: h('listUnregistered') },
  { method: 'GET',  path: '/unread', load: h('countUnread') },
]
