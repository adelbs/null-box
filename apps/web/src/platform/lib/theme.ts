// Tema claro, escuro ou do sistema, por aparelho. A primeira aplicação é em public/theme-init.js.
import { create } from 'zustand'

export type Theme = 'light' | 'dark' | 'system'
const BAR = { light: '#f8f7f4', dark: '#171615' }
const system = matchMedia('(prefers-color-scheme: dark)')

interface ThemeState { theme: Theme; dark: boolean; setTheme(theme: Theme): void }

const isDark = (theme: Theme) => theme === 'dark' || (theme === 'system' && system.matches)
const stored = (localStorage.getItem('theme') as Theme | null) ?? 'system'

export const useTheme = create<ThemeState>(set => ({
  theme: stored,
  dark: isDark(stored),
  setTheme(theme) {
    localStorage.setItem('theme', theme)
    set({ theme, dark: isDark(theme) })
  },
}))

useTheme.subscribe(({ dark }) => {
  document.documentElement.classList.toggle('dark', dark)
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? BAR.dark : BAR.light)
})
system.addEventListener('change', () => useTheme.setState(s => ({ dark: isDark(s.theme) })))
