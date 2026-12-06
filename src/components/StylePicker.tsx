interface StylePickerProps {
  type: 'paper' | 'ribbon'
  selected: string
  onSelect: (style: string) => void
}

const paperOptions = [
  { id: 'classic-red', name: 'Classic Red', preview: 'bg-gradient-to-br from-red-600 to-red-800' },
  { id: 'forest-green', name: 'Forest Green', preview: 'bg-gradient-to-br from-green-600 to-green-800' },
  { id: 'snowflakes', name: 'Snowflakes', preview: 'bg-gradient-to-br from-blue-400 to-blue-600' },
  { id: 'candy-cane', name: 'Candy Cane', preview: 'bg-gradient-to-br from-pink-200 to-red-400' },
  { id: 'starry-night', name: 'Starry Night', preview: 'bg-gradient-to-br from-indigo-600 to-purple-800' },
  { id: 'holly', name: 'Holly', preview: 'bg-gradient-to-br from-green-700 to-emerald-900' },
]

const ribbonOptions = [
  { id: 'gold-bow', name: 'Gold Bow', preview: 'bg-yellow-400', emoji: '🎀' },
  { id: 'silver-bow', name: 'Silver Bow', preview: 'bg-gray-300', emoji: '🎀' },
  { id: 'red-ribbon', name: 'Red Ribbon', preview: 'bg-red-500', emoji: '🎗️' },
  { id: 'green-ribbon', name: 'Green Ribbon', preview: 'bg-green-500', emoji: '🎗️' },
  { id: 'sparkle', name: 'Sparkle', preview: 'bg-gradient-to-r from-yellow-300 via-pink-300 to-purple-300', emoji: '✨' },
]

export function StylePicker({ type, selected, onSelect }: StylePickerProps) {
  const options = type === 'paper' ? paperOptions : ribbonOptions

  return (
    <div className="space-y-3">
      <label className="block text-sm font-semibold text-white/80">
        {type === 'paper' ? '🎁 Wrapping Paper' : '🎀 Ribbon Style'}
      </label>
      <div className="flex flex-wrap gap-3">
        {options.map((option) => (
          <button
            key={option.id}
            type="button"
            onClick={() => onSelect(option.id)}
            className={`group relative w-14 h-14 rounded-xl ${option.preview} shadow-lg transition-all duration-200 ${
              selected === option.id
                ? 'ring-4 ring-festive-gold scale-110'
                : 'hover:scale-105 opacity-80 hover:opacity-100'
            }`}
            title={option.name}
          >
            {'emoji' in option && 'emoji' in option && (
              <span className="absolute inset-0 flex items-center justify-center text-2xl">
                {(option as { emoji: string }).emoji}
              </span>
            )}
            {selected === option.id && (
              <span className="absolute -top-1 -right-1 w-5 h-5 bg-festive-gold rounded-full flex items-center justify-center text-xs">
                ✓
              </span>
            )}
          </button>
        ))}
      </div>
    </div>
  )
}
