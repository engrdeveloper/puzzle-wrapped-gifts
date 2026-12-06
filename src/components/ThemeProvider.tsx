import { createContext, useContext, useEffect, useState, ReactNode } from 'react'
import { Theme, getTheme } from '../themes'

interface ThemeContextType {
  theme: Theme
  setThemeId: (id: string) => void
  prefersReducedMotion: boolean
}

const ThemeContext = createContext<ThemeContextType | null>(null)

export function ThemeProvider({ children, initialThemeId = 'classic-holiday' }: { children: ReactNode; initialThemeId?: string }) {
  const [theme, setTheme] = useState<Theme>(getTheme(initialThemeId))
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false)

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    setPrefersReducedMotion(mediaQuery.matches)

    const handler = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches)
    mediaQuery.addEventListener('change', handler)
    return () => mediaQuery.removeEventListener('change', handler)
  }, [])

  useEffect(() => {
    const root = document.documentElement
    root.style.setProperty('--theme-primary', theme.colors.primary)
    root.style.setProperty('--theme-secondary', theme.colors.secondary)
    root.style.setProperty('--theme-accent', theme.colors.accent)
    root.style.setProperty('--theme-background', theme.colors.background)
    root.style.setProperty('--theme-text', theme.colors.text)
    root.style.setProperty('--theme-text-muted', theme.colors.textMuted)
    root.style.setProperty('--theme-card-bg', theme.colors.cardBg)
    root.style.setProperty('--theme-card-border', theme.colors.cardBorder)
    
    root.style.setProperty('--theme-heading-font', theme.fonts.heading)
    root.style.setProperty('--theme-body-font', theme.fonts.body)
    root.style.setProperty('--snow-color', theme.colors.text)

    document.body.style.background = theme.colors.backgroundGradient
    document.body.style.color = theme.colors.text
    document.body.style.fontFamily = theme.fonts.body
  }, [theme])

  const setThemeId = (id: string) => {
    setTheme(getTheme(id))
  }

  return (
    <ThemeContext.Provider value={{ theme, setThemeId, prefersReducedMotion }}>
      {children}
    </ThemeContext.Provider>
  )
}

export function useTheme() {
  const context = useContext(ThemeContext)
  if (!context) {
    throw new Error('useTheme must be used within ThemeProvider')
  }
  return context
}
