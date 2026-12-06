import { useState, useEffect } from 'react'
import { Theme } from '../themes'
import { useTheme } from './ThemeProvider'

interface ThemedGiftBoxProps {
  theme: Theme
  totalLayers: number
  currentLayer: number
  isTearing?: boolean
  onClick?: () => void
  size?: 'small' | 'medium' | 'large'
}

export function ThemedGiftBox({
  theme,
  totalLayers,
  currentLayer,
  isTearing = false,
  onClick,
  size = 'large',
}: ThemedGiftBoxProps) {
  const { prefersReducedMotion } = useTheme()
  const [animating, setAnimating] = useState(false)
  const [animationClass, setAnimationClass] = useState('')

  const sizeClasses = {
    small: 'w-24 h-24',
    medium: 'w-40 h-40',
    large: 'w-64 h-64 md:w-80 md:h-80',
  }

  useEffect(() => {
    if (isTearing && !prefersReducedMotion) {
      setAnimating(true)
      setAnimationClass(getAnimationClass(theme.animation.unwrapStyle))
      const timer = setTimeout(() => {
        setAnimating(false)
        setAnimationClass('')
      }, 800)
      return () => clearTimeout(timer)
    }
  }, [isTearing, currentLayer, theme.animation.unwrapStyle, prefersReducedMotion])

  const layersRemaining = totalLayers - currentLayer

  return (
    <div
      className={`gift-box ${sizeClasses[size]} relative ${onClick ? 'cursor-pointer hover:scale-105 active:scale-95' : ''} transition-transform`}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? (e) => e.key === 'Enter' && onClick() : undefined}
      aria-label={onClick ? `Gift box with ${layersRemaining} layers remaining` : undefined}
    >
      <div
        className={`absolute inset-0 rounded-2xl shadow-2xl overflow-hidden ${animating ? animationClass : ''}`}
        style={{ background: theme.paper.gradient }}
      >
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            backgroundImage: theme.paper.overlay,
            opacity: 0.45,
          }}
        />
        <div 
          className="absolute inset-0 flex flex-wrap justify-center items-center text-2xl gap-4 p-4"
          style={{ opacity: theme.paper.patternOpacity }}
        >
          {Array.from({ length: 16 }).map((_, i) => (
            <span key={i}>{theme.paper.pattern}</span>
          ))}
        </div>

        <div 
          className="absolute top-0 left-1/2 -translate-x-1/2 w-6 h-full"
          style={{ background: theme.ribbon.color }}
        />
        <div 
          className="absolute top-1/2 left-0 -translate-y-1/2 w-full h-6"
          style={{ background: theme.ribbon.color }}
        />

        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-5xl md:text-6xl drop-shadow-lg">
          {theme.ribbon.emoji}
        </div>

        {layersRemaining > 0 && (
          <div 
            className="absolute bottom-3 right-3 backdrop-blur-sm rounded-full px-3 py-1 text-sm font-bold"
            style={{ 
              backgroundColor: 'rgba(0,0,0,0.3)',
              color: '#fff'
            }}
          >
            {layersRemaining} layer{layersRemaining > 1 ? 's' : ''}
          </div>
        )}
      </div>
    </div>
  )
}

function getAnimationClass(style: string): string {
  const animations: Record<string, string> = {
    tear: 'animate-tear',
    dissolve: 'animate-dissolve',
    spiral: 'animate-spiral',
    shatter: 'animate-shatter',
    melt: 'animate-melt',
    glitch: 'animate-glitch',
  }
  return animations[style] || animations.tear
}
