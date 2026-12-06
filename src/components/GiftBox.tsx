import { useState, useEffect } from 'react'

interface GiftBoxProps {
  paperStyle: string
  ribbonStyle: string
  totalLayers: number
  currentLayer: number
  isTearing?: boolean
  onClick?: () => void
  size?: 'small' | 'medium' | 'large'
}

const paperStyles: Record<string, { bg: string; pattern: string }> = {
  'classic-red': {
    bg: 'bg-gradient-to-br from-red-600 to-red-800',
    pattern: '',
  },
  'forest-green': {
    bg: 'bg-gradient-to-br from-green-600 to-green-800',
    pattern: '',
  },
  'snowflakes': {
    bg: 'bg-gradient-to-br from-blue-400 to-blue-600',
    pattern: '❄️',
  },
  'candy-cane': {
    bg: 'bg-gradient-to-br from-pink-200 to-red-400',
    pattern: '🍬',
  },
  'starry-night': {
    bg: 'bg-gradient-to-br from-indigo-600 to-purple-800',
    pattern: '⭐',
  },
  'holly': {
    bg: 'bg-gradient-to-br from-green-700 to-emerald-900',
    pattern: '🍀',
  },
}

const ribbonStyles: Record<string, { color: string; emoji: string }> = {
  'gold-bow': { color: 'bg-yellow-400', emoji: '🎀' },
  'silver-bow': { color: 'bg-gray-300', emoji: '🎀' },
  'red-ribbon': { color: 'bg-red-500', emoji: '🎗️' },
  'green-ribbon': { color: 'bg-green-500', emoji: '🎗️' },
  'sparkle': { color: 'bg-gradient-to-r from-yellow-300 via-pink-300 to-purple-300', emoji: '✨' },
}

export function GiftBox({
  paperStyle,
  ribbonStyle,
  totalLayers,
  currentLayer,
  isTearing = false,
  onClick,
  size = 'large',
}: GiftBoxProps) {
  const [showTear, setShowTear] = useState(false)
  const paper = paperStyles[paperStyle] || paperStyles['classic-red']
  const ribbon = ribbonStyles[ribbonStyle] || ribbonStyles['gold-bow']

  const sizeClasses = {
    small: 'w-24 h-24',
    medium: 'w-40 h-40',
    large: 'w-64 h-64 md:w-80 md:h-80',
  }

  useEffect(() => {
    if (isTearing) {
      setShowTear(true)
      const timer = setTimeout(() => setShowTear(false), 800)
      return () => clearTimeout(timer)
    }
  }, [isTearing, currentLayer])

  const layersRemaining = totalLayers - currentLayer

  return (
    <div
      className={`gift-box ${sizeClasses[size]} relative cursor-pointer transition-transform hover:scale-105 ${onClick ? 'active:scale-95' : ''}`}
      onClick={onClick}
    >
      <div
        className={`absolute inset-0 rounded-2xl ${paper.bg} paper-texture shadow-2xl overflow-hidden ${showTear ? 'unwrap-layer tearing' : ''}`}
      >
        {paper.pattern && (
          <div className="absolute inset-0 flex flex-wrap justify-center items-center opacity-30 text-2xl gap-4 p-4">
            {Array.from({ length: 16 }).map((_, i) => (
              <span key={i}>{paper.pattern}</span>
            ))}
          </div>
        )}

        <div className={`absolute top-0 left-1/2 -translate-x-1/2 w-6 h-full ${ribbon.color}`} />
        <div className={`absolute top-1/2 left-0 -translate-y-1/2 w-full h-6 ${ribbon.color}`} />

        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-5xl md:text-6xl">
          {ribbon.emoji}
        </div>

        {layersRemaining > 0 && (
          <div className="absolute bottom-3 right-3 bg-black/30 backdrop-blur-sm rounded-full px-3 py-1 text-sm font-bold text-white">
            {layersRemaining} layer{layersRemaining > 1 ? 's' : ''}
          </div>
        )}
      </div>
    </div>
  )
}
