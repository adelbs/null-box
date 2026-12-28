import { AtSign, Inbox, MailQuestionMark } from 'lucide-react'
import { startApp } from '@/platform/start'
import AliasesView from '@/mailbox/AliasesView'
import AliasView from '@/mailbox/AliasView'
import InboxView from '@/mailbox/InboxView'
import MessageView from '@/mailbox/MessageView'
import UnregisteredAddressView from '@/mailbox/UnregisteredAddressView'
import UnregisteredView from '@/mailbox/UnregisteredView'
import { RegisteredUnread, UnregisteredUnread } from '@/mailbox/unread'
import './index.css'

startApp({
  nav: [{ items: [{ to: '/', label: 'Entrada', icon: Inbox, badge: RegisteredUnread }, { to: '/aliases', label: 'Aliases', icon: AtSign, badge: RegisteredUnread }, { to: '/nao-cadastrados', label: 'Não cadastrados', icon: MailQuestionMark, badge: UnregisteredUnread }] }],
  routes: [
    { index: true, element: <InboxView /> },
    { path: 'mensagens/:box/:address/:id', element: <MessageView /> },
    { path: 'aliases', element: <AliasesView /> },
    { path: 'aliases/:address', element: <AliasView /> },
    { path: 'nao-cadastrados', element: <UnregisteredView /> },
    { path: 'nao-cadastrados/:address', element: <UnregisteredAddressView /> },
  ],
})
