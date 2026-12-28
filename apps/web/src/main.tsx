import { House } from 'lucide-react'
import { startApp } from '@/platform/start'
import HomeView from '@/views/HomeView'
import './index.css'

startApp({
  nav: [{ items: [{ to: '/', label: 'Início', icon: House }] }],
  routes: [{ index: true, element: <HomeView /> }],
})
