import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

/** Junta classes do Tailwind resolvendo conflitos */
export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs))

const dateTime = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' })
export const formatDateTime = (iso: string) => dateTime.format(new Date(iso))

/** "há 5 min", "há 2 h", "ontem"… */
export function timeAgo(iso: string, now = Date.now()): string {
  const min = Math.floor(Math.max(0, now - Date.parse(iso)) / 60_000)
  if (min < 1) return 'agora'
  if (min < 60) return `há ${min} min`
  const h = Math.floor(min / 60)
  if (h < 24) return `há ${h} h`
  const d = Math.floor(h / 24)
  return d === 1 ? 'ontem' : `há ${d} dias`
}
