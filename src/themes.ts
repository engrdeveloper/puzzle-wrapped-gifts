export interface Theme {
  id: string
  name: string
  description: string
  colors: {
    primary: string
    secondary: string
    accent: string
    background: string
    backgroundGradient: string
    text: string
    textMuted: string
    cardBg: string
    cardBorder: string
  }
  paper: {
    gradient: string
    pattern: string
    patternOpacity: number
    overlay?: string
  }
  ribbon: {
    color: string
    emoji: string
  }
  fonts: {
    heading: string
    body: string
  }
  animation: {
    unwrapStyle: 'tear' | 'dissolve' | 'spiral' | 'shatter' | 'melt' | 'glitch'
    particleEmoji: string[]
  }
}

export const themes: Record<string, Theme> = {
  'classic-holiday': {
    id: 'classic-holiday',
    name: 'Classic Holiday',
    description: 'Traditional red & gold festive warmth',
    colors: {
      primary: '#c41e3a',
      secondary: '#228b22',
      accent: '#ffd700',
      background: '#1a1a2e',
      backgroundGradient: 'linear-gradient(135deg, #1a1a2e 0%, #2d1f3d 50%, #1a2a1a 100%)',
      text: '#ffffff',
      textMuted: 'rgba(255,255,255,0.6)',
      cardBg: 'rgba(255,255,255,0.05)',
      cardBorder: 'rgba(255,255,255,0.1)',
    },
    paper: {
      gradient: 'linear-gradient(135deg, #c41e3a 0%, #8b0000 100%)',
      pattern: '🎄',
      patternOpacity: 0.22,
      overlay: 'repeating-linear-gradient(45deg, rgba(255,215,0,0.18) 0 8px, transparent 8px 16px)',
    },
    ribbon: {
      color: 'linear-gradient(135deg, #ffd700 0%, #ffb300 100%)',
      emoji: '🎀',
    },
    fonts: {
      heading: "'Playfair Display', serif",
      body: "'Nunito', sans-serif",
    },
    animation: {
      unwrapStyle: 'tear',
      particleEmoji: ['🎄', '⭐', '🎅', '❄️', '🔔'],
    },
  },

  'midnight-aurora': {
    id: 'midnight-aurora',
    name: 'Midnight Aurora',
    description: 'Northern lights dancing in the dark sky',
    colors: {
      primary: '#7b68ee',
      secondary: '#00d4aa',
      accent: '#ff6b9d',
      background: '#0a0a1a',
      backgroundGradient: 'linear-gradient(135deg, #0a0a1a 0%, #1a0a2e 25%, #0a1a2e 50%, #0a2a1a 75%, #0a0a1a 100%)',
      text: '#e0e0ff',
      textMuted: 'rgba(224,224,255,0.6)',
      cardBg: 'rgba(123,104,238,0.1)',
      cardBorder: 'rgba(123,104,238,0.3)',
    },
    paper: {
      gradient: 'linear-gradient(135deg, #1a0a3e 0%, #0a2a4e 50%, #0a3a3a 100%)',
      pattern: '✨',
      patternOpacity: 0.35,
      overlay: 'radial-gradient(circle at 20% 20%, rgba(0,212,170,0.45), transparent 40%), radial-gradient(circle at 80% 70%, rgba(255,107,157,0.4), transparent 42%)',
    },
    ribbon: {
      color: 'linear-gradient(90deg, #7b68ee 0%, #00d4aa 50%, #ff6b9d 100%)',
      emoji: '🌌',
    },
    fonts: {
      heading: "'Outfit', sans-serif",
      body: "'Outfit', sans-serif",
    },
    animation: {
      unwrapStyle: 'dissolve',
      particleEmoji: ['✨', '🌟', '💫', '🌙', '⚡'],
    },
  },

  'candy-cane': {
    id: 'candy-cane',
    name: 'Candy Cane',
    description: 'Sweet stripes and sugary delights',
    colors: {
      primary: '#c81e3a',
      secondary: '#ffe4e6',
      accent: '#9f1239',
      background: '#fff5f5',
      backgroundGradient: 'linear-gradient(135deg, #fff5f5 0%, #ffe4e6 50%, #ffd6d9 100%)',
      text: '#2d1f2d',
      textMuted: 'rgba(45,31,45,0.6)',
      cardBg: 'rgba(255,71,87,0.08)',
      cardBorder: 'rgba(255,71,87,0.2)',
    },
    paper: {
      gradient: 'repeating-linear-gradient(45deg, #ff4757 0px, #ff4757 20px, #ffffff 20px, #ffffff 40px)',
      pattern: '🍬',
      patternOpacity: 0.28,
      overlay: 'repeating-linear-gradient(-45deg, rgba(255,255,255,0.28) 0 10px, transparent 10px 20px)',
    },
    ribbon: {
      color: 'linear-gradient(135deg, #ff6b81 0%, #ff4757 100%)',
      emoji: '🍭',
    },
    fonts: {
      heading: "'Chewy', cursive",
      body: "'Nunito', sans-serif",
    },
    animation: {
      unwrapStyle: 'spiral',
      particleEmoji: ['🍬', '🍭', '🎀', '💝', '🧁'],
    },
  },

  'nordic-minimal': {
    id: 'nordic-minimal',
    name: 'Nordic Minimal',
    description: 'Clean Scandinavian winter elegance',
    colors: {
      primary: '#2c3e50',
      secondary: '#95a5a6',
      accent: '#9a3412',
      background: '#f8f9fa',
      backgroundGradient: 'linear-gradient(180deg, #f8f9fa 0%, #ecf0f1 50%, #e8eced 100%)',
      text: '#2c3e50',
      textMuted: 'rgba(44,62,80,0.6)',
      cardBg: 'rgba(44,62,80,0.03)',
      cardBorder: 'rgba(44,62,80,0.1)',
    },
    paper: {
      gradient: 'linear-gradient(135deg, #ecf0f1 0%, #d5dbdb 100%)',
      pattern: '❄',
      patternOpacity: 0.35,
      overlay: 'repeating-linear-gradient(90deg, rgba(44,62,80,0.12) 0 1px, transparent 1px 18px), repeating-linear-gradient(0deg, rgba(44,62,80,0.12) 0 1px, transparent 1px 18px)',
    },
    ribbon: {
      color: 'linear-gradient(135deg, #2c3e50 0%, #34495e 100%)',
      emoji: '🌲',
    },
    fonts: {
      heading: "'Fraunces', serif",
      body: "'DM Sans', sans-serif",
    },
    animation: {
      unwrapStyle: 'melt',
      particleEmoji: ['❄️', '🌲', '🦌', '⛷️', '🏔️'],
    },
  },

  'neon-arcade': {
    id: 'neon-arcade',
    name: 'Neon Arcade',
    description: 'Retro gaming vibes with electric colors',
    colors: {
      primary: '#ff00ff',
      secondary: '#00ffff',
      accent: '#ffff00',
      background: '#0a0a0a',
      backgroundGradient: 'linear-gradient(135deg, #0a0a0a 0%, #1a0a1a 50%, #0a1a1a 100%)',
      text: '#ffffff',
      textMuted: 'rgba(255,255,255,0.7)',
      cardBg: 'rgba(255,0,255,0.1)',
      cardBorder: 'rgba(0,255,255,0.3)',
    },
    paper: {
      gradient: 'linear-gradient(135deg, #1a0a2e 0%, #0a0a1a 50%, #0a1a2e 100%)',
      pattern: '👾',
      patternOpacity: 0.35,
      overlay: 'repeating-linear-gradient(0deg, rgba(0,255,255,0.18) 0 2px, transparent 2px 6px)',
    },
    ribbon: {
      color: 'linear-gradient(90deg, #ff00ff 0%, #00ffff 100%)',
      emoji: '🕹️',
    },
    fonts: {
      heading: "'Orbitron', sans-serif",
      body: "'Exo 2', sans-serif",
    },
    animation: {
      unwrapStyle: 'glitch',
      particleEmoji: ['👾', '🕹️', '💜', '💙', '⚡'],
    },
  },

  'botanical': {
    id: 'botanical',
    name: 'Botanical Garden',
    description: 'Natural greens and floral elegance',
    colors: {
      primary: '#2d5a27',
      secondary: '#8fbc8f',
      accent: '#7a4e00',
      background: '#f0f7f0',
      backgroundGradient: 'linear-gradient(135deg, #f0f7f0 0%, #e8f5e9 50%, #c8e6c9 100%)',
      text: '#1b3a1b',
      textMuted: 'rgba(27,58,27,0.6)',
      cardBg: 'rgba(45,90,39,0.05)',
      cardBorder: 'rgba(45,90,39,0.15)',
    },
    paper: {
      gradient: 'linear-gradient(135deg, #2d5a27 0%, #3d6b37 50%, #4d7c47 100%)',
      pattern: '🌿',
      patternOpacity: 0.28,
      overlay: 'radial-gradient(circle at 30% 30%, rgba(218,165,32,0.35), transparent 35%), radial-gradient(circle at 70% 80%, rgba(255,255,255,0.15), transparent 40%)',
    },
    ribbon: {
      color: 'linear-gradient(135deg, #daa520 0%, #cd853f 100%)',
      emoji: '🌸',
    },
    fonts: {
      heading: "'Fraunces', serif",
      body: "'Source Sans 3', sans-serif",
    },
    animation: {
      unwrapStyle: 'shatter',
      particleEmoji: ['🌿', '🌸', '🍃', '🌺', '🦋'],
    },
  },
}

export const themeList = Object.values(themes)

export function getTheme(id: string): Theme {
  return themes[id] || themes['classic-holiday']
}
