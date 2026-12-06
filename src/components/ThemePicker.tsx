import { themeList, Theme } from '../themes'

interface ThemePickerProps {
  selected: string
  onSelect: (themeId: string) => void
}

export function ThemePicker({ selected, onSelect }: ThemePickerProps) {
  return (
    <div className="space-y-4">
      <label className="block text-sm font-semibold opacity-80">
        🎨 Choose a Theme
      </label>
      <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
        {themeList.map((theme) => (
          <ThemeCard
            key={theme.id}
            theme={theme}
            isSelected={selected === theme.id}
            onSelect={() => onSelect(theme.id)}
          />
        ))}
      </div>
    </div>
  )
}

function ThemeCard({ 
  theme, 
  isSelected, 
  onSelect 
}: { 
  theme: Theme
  isSelected: boolean
  onSelect: () => void 
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={`group relative rounded-xl p-4 text-left transition-all duration-200 ${
        isSelected 
          ? 'ring-4 ring-yellow-400 ring-offset-2 ring-offset-transparent scale-105' 
          : 'hover:scale-105 opacity-80 hover:opacity-100'
      }`}
      style={{
        background: theme.paper.gradient,
      }}
      aria-pressed={isSelected}
      aria-label={`${theme.name} theme: ${theme.description}`}
    >
      <div className="absolute inset-0 bg-black/45" aria-hidden="true" />
      <div className="relative z-10">
        <div className="flex items-center gap-2 mb-2">
          <span className="text-2xl">{theme.ribbon.emoji}</span>
          <span className="font-bold text-white drop-shadow-md text-sm">
            {theme.name}
          </span>
        </div>
        <p className="text-xs text-white/80 drop-shadow-sm line-clamp-2">
          {theme.description}
        </p>
        
        <div className="flex gap-1 mt-3">
          <div 
            className="w-4 h-4 rounded-full border border-white/30"
            style={{ backgroundColor: theme.colors.primary }}
          />
          <div 
            className="w-4 h-4 rounded-full border border-white/30"
            style={{ backgroundColor: theme.colors.secondary }}
          />
          <div 
            className="w-4 h-4 rounded-full border border-white/30"
            style={{ backgroundColor: theme.colors.accent }}
          />
        </div>
      </div>

      {isSelected && (
        <div 
          className="absolute top-2 right-2 w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold"
          style={{ 
            backgroundColor: theme.colors.accent,
            color: theme.colors.background
          }}
        >
          ✓
        </div>
      )}

      <div 
        className="absolute inset-0 rounded-xl opacity-20"
        style={{ 
          backgroundImage: `radial-gradient(${theme.paper.pattern} 1px, transparent 1px)`,
          backgroundSize: '20px 20px'
        }}
      />
    </button>
  )
}
