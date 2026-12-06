import { useEffect, useState } from 'react'
import { Theme } from '../themes'
import { useTheme } from './ThemeProvider'

interface ConfettiPiece {
  id: number
  left: number
  emoji: string
  delay: number
  rotation: number
  size: number
}

interface ThemedConfettiProps {
  theme: Theme
}

export function ThemedConfetti({ theme }: ThemedConfettiProps) {
  const { prefersReducedMotion } = useTheme()
  const [pieces, setPieces] = useState<ConfettiPiece[]>([])

  useEffect(() => {
    if (prefersReducedMotion) {
      setPieces([])
      return
    }

    const emojis = theme.animation.particleEmoji
    const newPieces: ConfettiPiece[] = Array.from({ length: 60 }, (_, i) => ({
      id: i,
      left: Math.random() * 100,
      emoji: emojis[Math.floor(Math.random() * emojis.length)],
      delay: Math.random() * 0.8,
      rotation: Math.random() * 360,
      size: 0.8 + Math.random() * 0.8,
    }))
    setPieces(newPieces)

    const timer = setTimeout(() => setPieces([]), 4000)
    return () => clearTimeout(timer)
  }, [theme, prefersReducedMotion])

  if (prefersReducedMotion || pieces.length === 0) return null

  return (
    <div className="fixed inset-0 pointer-events-none z-50 overflow-hidden" aria-hidden="true">
      {pieces.map((piece) => (
        <div
          key={piece.id}
          className="absolute animate-confetti-fall"
          style={{
            left: `${piece.left}%`,
            animationDelay: `${piece.delay}s`,
            transform: `rotate(${piece.rotation}deg)`,
            fontSize: `${piece.size}rem`,
          }}
        >
          {piece.emoji}
        </div>
      ))}
    </div>
  )
}
