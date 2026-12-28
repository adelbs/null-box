import { AtSign } from 'lucide-react'
import { Navigate } from 'react-router-dom'
import { startApp } from '@/platform/start'
import AliasesView from '@/mailbox/AliasesView'
import AliasView from '@/mailbox/AliasView'
import './index.css'

startApp({
  nav: [{ items: [{ to: '/aliases', label: 'Aliases', icon: AtSign }] }],
  routes: [
    { index: true, element: <Navigate to="/aliases" replace /> },
    { path: 'aliases', element: <AliasesView /> },
    { path: 'aliases/:address', element: <AliasView /> },
  ],
})
