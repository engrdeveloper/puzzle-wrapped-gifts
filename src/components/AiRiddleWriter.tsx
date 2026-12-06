import { useState } from 'react'

export interface DraftRiddle {
  question: string
  answers: string[]
  hint: string
}

interface Props {
  onDrafted: (riddles: DraftRiddle[]) => void
}

const EXAMPLES = ['First date at a taco truck in Lahore', 'Our dog Biscuit', 'Singing Bohemian Rhapsody on the road trip']

export function AiRiddleWriter({ onDrafted }: Props) {
  const [memories, setMemories] = useState<string[]>(['', '', ''])
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [remaining, setRemaining] = useState<number | null>(null)

  const filled = memories.map((m) => m.trim()).filter(Boolean)

  const update = (i: number, v: string) => {
    const next = [...memories]
    next[i] = v
    setMemories(next)
  }

  const write = async () => {
    if (!filled.length || busy) return
    setBusy(true)
    setNote('')
    try {
      const res = await fetch('/api/ai/riddles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ memories: filled }),
      })
      const data = await res.json().catch(() => ({}))
      if (typeof data.remaining === 'number') setRemaining(data.remaining)
      if (!res.ok || !Array.isArray(data.riddles) || data.riddles.length === 0) {
        setNote(data.message || data.error || "The AI couldn't write riddles just now. You can still write them by hand below.")
        return
      }
      onDrafted(data.riddles)
      setNote(`✨ ${data.riddles.length} riddle${data.riddles.length > 1 ? 's' : ''} drafted below. Tweak anything you like before saving.`)
    } catch {
      setNote("The AI couldn't write riddles just now. You can still write them by hand below.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="ai-panel space-y-4" aria-labelledby="ai-writer-title" data-testid="ai-writer">
      <div className="flex items-start gap-3">
        <span className="text-3xl" aria-hidden="true">🪄</span>
        <div>
          <h3 id="ai-writer-title" className="font-bold text-lg">Write riddles with AI</h3>
          <p className="text-sm opacity-70">
            Drop in a few memories only the two of you share. AI turns them into riddles you can edit.
          </p>
        </div>
      </div>

      <div className="space-y-2">
        {memories.map((m, i) => (
          <div key={i} className="flex items-center gap-2">
            <span className="memory-chip shrink-0" aria-hidden="true">💭 {i + 1}</span>
            <label htmlFor={`memory-${i}`} className="sr-only">Memory {i + 1}</label>
            <input
              id={`memory-${i}`}
              type="text"
              value={m}
              maxLength={200}
              onChange={(e) => update(i, e.target.value)}
              placeholder={EXAMPLES[i] ?? 'Another memory...'}
              className="input-festive"
            />
          </div>
        ))}
        {memories.length < 5 && (
          <button type="button" className="text-sm opacity-60 hover:opacity-100" onClick={() => setMemories([...memories, ''])}>
            + Add a memory
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={write}
          disabled={busy || filled.length === 0 || remaining === 0}
          className={`ai-sparkle-btn ${busy ? 'is-busy' : ''}`}
          aria-busy={busy}
        >
          {busy ? '✨ Wrapping words…' : '✨ Write riddles with AI'}
        </button>
        {remaining !== null && (
          <span className="text-xs opacity-60">{remaining} AI draft{remaining === 1 ? '' : 's'} left this hour</span>
        )}
      </div>

      {note && (
        <p className="text-sm drop-in" role="status" data-testid="ai-note">
          {note}
        </p>
      )}
    </section>
  )
}
