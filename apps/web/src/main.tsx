import { AtSign, Inbox } from 'lucide-react'
import { startApp } from '@/platform/start'
import AliasesView from '@/mailbox/AliasesView'
import AliasView from '@/mailbox/AliasView'
import InboxView from '@/mailbox/InboxView'
import MessageView from '@/mailbox/MessageView'
import './index.css'

startApp({
  nav: [{ items: [{ to: '/', label: 'Entrada', icon: Inbox }, { to: '/aliases', label: 'Aliases', icon: AtSign }] }],
  routes: [
    { index: true, element: <InboxView /> },
    { path: 'mensagens/:box/:address/:id', element: <MessageView /> },
    { path: 'aliases', element: <AliasesView /> },
    { path: 'aliases/:address', element: <AliasView /> },
  ],
})
