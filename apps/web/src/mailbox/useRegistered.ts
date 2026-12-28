import { useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { closeLayersThen } from '@/platform/lib/backLayers'
import type { Alias } from './aliasStore'
import { refreshUnread } from './unread'
import { useUnregisteredStore } from './unregisteredStore'

/** Depois de cadastrar um endereço que já tinha mensagens: elas mudaram de lugar, então abre a tela do alias */
export function useRegistered() {
  const navigate = useNavigate()
  return useCallback((alias: Alias) => {
    const { groups } = useUnregisteredStore.getState()
    useUnregisteredStore.setState({ groups: groups?.filter(g => g.address !== alias.address) ?? null })
    void refreshUnread()
    closeLayersThen(() => navigate(`/aliases/${encodeURIComponent(alias.address)}`, { replace: true }))
  }, [navigate])
}
