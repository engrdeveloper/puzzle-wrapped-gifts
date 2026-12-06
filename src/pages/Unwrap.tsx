import { useState, useEffect } from 'react'
import { useParams, Link } from 'react-router-dom'
import { ThemedGiftBox } from '../components/ThemedGiftBox'
import { ThemedConfetti } from '../components/ThemedConfetti'
import { ThemeProvider, useTheme } from '../components/ThemeProvider'
import { getTheme, Theme } from '../themes'
import { GiftReveal, type RevealPayload } from '../components/GiftReveal'
import { ReactionRecorder } from '../components/ReactionRecorder'

interface GiftData {
  id: string
  senderName: string
  recipientName: string
  themeId: string
  totalLayers: number
  currentLayer: number
  opened: boolean
  question: string | null
  hints: string[] | null
  hintsLeft?: number
  payload: RevealPayload | null
  reactionSent?: boolean
}

function UnwrapContent() {
  const { token } = useParams<{ token: string }>()
  const { setThemeId, prefersReducedMotion } = useTheme()
  const [gift, setGift] = useState<GiftData | null>(null)
  const [theme, setTheme] = useState<Theme>(getTheme('classic-holiday'))
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [answer, setAnswer] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [wrongAnswer, setWrongAnswer] = useState(false)
  const [hintBusy, setHintBusy] = useState(false)
  const [hintNote, setHintNote] = useState('')
  const [tearing, setTearing] = useState(false)
  const [showConfetti, setShowConfetti] = useState(false)
  const [justOpened, setJustOpened] = useState(false)

  useEffect(() => {
    const load = async () => {
      if (token === 'demo-unwrap') {
        await fetch('/api/demo/seed', { method: 'POST' }).catch(() => undefined)
      }
      await fetchGift()
    }
    load()
  }, [token])

  const fetchGift = async () => {
    try {
      const res = await fetch(`/api/gifts/recipient/${token}`)
      if (!res.ok) {
        if (res.status === 404) {
          setError('Gift not found. Check your link!')
        } else {
          throw new Error('Failed to load gift')
        }
        return
      }
      const data = await res.json()
      setGift(data)
      const giftTheme = getTheme(data.themeId)
      setTheme(giftTheme)
      setThemeId(data.themeId)
      if (data.opened && !justOpened) {
        setShowConfetti(true)
      }
    } catch {
      setError('Something went wrong. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const handleGuess = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!answer.trim() || submitting) return

    setSubmitting(true)
    setWrongAnswer(false)
    setError('')

    try {
      const res = await fetch(`/api/gifts/recipient/${token}/guess`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ answer: answer.trim() }),
      })

      const data = await res.json()

      if (res.status === 429) {
        setError(`Too many guesses! Wait ${data.retryAfter} seconds.`)
        return
      }

      if (!res.ok) {
        throw new Error(data.error || 'Failed to submit answer')
      }

      if (data.correct) {
        if (!prefersReducedMotion) {
          setTearing(true)
        }
        setAnswer('')
        setHintNote('')

        const delay = prefersReducedMotion ? 100 : 800
        setTimeout(() => {
          setTearing(false)
          if (data.opened) {
            setJustOpened(true)
            setShowConfetti(true)
            setGift((prev) =>
              prev
                ? {
                    ...prev,
                    opened: true,
                    currentLayer: prev.totalLayers,
                    payload: data.payload,
                    question: null,
                    hints: null,
                  }
                : null
            )
          } else {
            setGift((prev) =>
              prev
                ? {
                    ...prev,
                    currentLayer: data.currentLayer,
                    question: data.question,
                    hints: data.hints ?? [],
                    hintsLeft: data.hintsLeft ?? 3,
                  }
                : null
            )
          }
        }, delay)
      } else {
        setWrongAnswer(true)
        setTimeout(() => setWrongAnswer(false), 500)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setSubmitting(false)
    }
  }

  const askHint = async () => {
    if (hintBusy || !gift) return
    setHintBusy(true)
    setHintNote('')
    try {
      const res = await fetch(`/api/gifts/recipient/${token}/hint`, { method: 'POST' })
      const data = await res.json().catch(() => ({}))
      if (Array.isArray(data.hints)) {
        setGift((prev) => (prev ? { ...prev, hints: data.hints, hintsLeft: data.hintsLeft ?? prev.hintsLeft } : prev))
      }
      if (data.message) setHintNote(data.message)
    } catch {
      setHintNote('Hints are resting for now. Trust your memories!')
    } finally {
      setHintBusy(false)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className={`text-6xl mb-4 ${!prefersReducedMotion ? 'animate-bounce' : ''}`}>🎁</div>
          <p className="opacity-60">Loading your gift...</p>
        </div>
      </div>
    )
  }

  if (error && !gift) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4">
        <div className="card-festive text-center max-w-md">
          <div className="text-6xl mb-4">😕</div>
          <h1 className="text-2xl font-bold mb-2">Oops!</h1>
          <p className="opacity-60 mb-6">{error}</p>
          <Link to="/" className="btn-primary">
            Go Home
          </Link>
        </div>
      </div>
    )
  }

  if (!gift) return null

  return (
    <div className="min-h-screen py-8 px-4">
      {showConfetti && <ThemedConfetti theme={theme} />}

      <main className="max-w-lg mx-auto text-center">
        <p className="opacity-60 mb-2">A gift for</p>
        <h1 
          className="text-3xl md:text-4xl font-bold mb-1"
          style={{ color: theme.colors.accent }}
        >
          {gift.recipientName}
        </h1>
        <p className="opacity-60 mb-8">from {gift.senderName}</p>

        <div className="flex justify-center mb-8">
          <div className={wrongAnswer && !prefersReducedMotion ? 'shake' : ''}>
            <ThemedGiftBox
              theme={theme}
              totalLayers={gift.totalLayers}
              currentLayer={gift.currentLayer}
              isTearing={tearing}
              size="large"
            />
          </div>
        </div>

        {!gift.opened && (
          <>
            <div className="mb-4">
              <div className="flex gap-1 justify-center mb-2" role="progressbar" aria-valuenow={gift.currentLayer} aria-valuemin={0} aria-valuemax={gift.totalLayers}>
                {Array.from({ length: gift.totalLayers }).map((_, i) => (
                  <div
                    key={i}
                    className="w-8 h-2 rounded-full transition-colors"
                    style={{ 
                      backgroundColor: i < gift.currentLayer ? theme.colors.accent : 'rgba(255,255,255,0.2)'
                    }}
                  />
                ))}
              </div>
              <p className="text-sm opacity-60">
                Layer {gift.currentLayer + 1} of {gift.totalLayers}
              </p>
            </div>

            <div className="card-festive">
              <p className="text-lg font-semibold mb-4">{gift.question}</p>

              {error && (
                <div 
                  className="rounded-xl p-3 mb-4 text-sm"
                  style={{ 
                    backgroundColor: 'rgba(239, 68, 68, 0.1)',
                    border: '1px solid rgba(239, 68, 68, 0.3)',
                    color: '#fca5a5'
                  }}
                  role="alert"
                >
                  {error}
                </div>
              )}

              <form onSubmit={handleGuess} className="space-y-4">
                <label htmlFor="answer-input" className="sr-only">Your answer</label>
                <input
                  id="answer-input"
                  type="text"
                  value={answer}
                  onChange={(e) => {
                    setAnswer(e.target.value)
                    setError('')
                  }}
                  placeholder="Type your answer..."
                  className="input-festive text-center"
                  autoFocus
                  autoComplete="off"
                />

                <button
                  type="submit"
                  disabled={submitting || !answer.trim()}
                  className="btn-primary w-full"
                  aria-busy={submitting}
                >
                  {submitting ? 'Checking...' : '🎁 Unwrap Layer'}
                </button>
              </form>

              <div className="mt-5 space-y-3" data-testid="hint-area">
                {(gift.hints ?? []).map((h, i) => (
                  <div
                    key={`${gift.currentLayer}-${i}`}
                    className="hint-tag"
                    style={{ ['--tilt' as string]: `${i % 2 === 0 ? -0.6 : 0.5}deg` }}
                    data-testid="hint-tag"
                  >
                    <span className="text-xs font-bold uppercase tracking-wider mr-2" style={{ color: theme.colors.accent }}>
                      Hint {i + 1}
                    </span>
                    {h}
                  </div>
                ))}
                <div className="flex flex-col items-center gap-2">
                  <div className="hint-meter" aria-label={`${3 - (gift.hintsLeft ?? 3)} of 3 hints used`}>
                    {[0, 1, 2].map((i) => (
                      <span key={i} className={i < 3 - (gift.hintsLeft ?? 3) ? 'on' : ''} />
                    ))}
                  </div>
                  {(gift.hintsLeft ?? 3) > 0 && (
                    <button
                      type="button"
                      onClick={askHint}
                      disabled={hintBusy}
                      className="text-sm font-semibold rounded-full px-4 py-1.5 transition-opacity hover:opacity-100 opacity-80"
                      style={{ border: `1px dashed ${theme.colors.accent}`, color: theme.colors.accent }}
                      aria-busy={hintBusy}
                      data-testid="hint-button"
                    >
                      {hintBusy ? '🔍 Thinking…' : (gift.hints?.length ?? 0) === 0 ? '💡 Need a hint?' : '💡 A clearer hint, please'}
                    </button>
                  )}
                  {hintNote && <p className="text-xs opacity-70" role="status">{hintNote}</p>}
                </div>
              </div>

              {wrongAnswer && (
                <p className="mt-4 text-sm" style={{ color: '#f87171' }} role="alert">
                  That's not quite right. Try again!
                </p>
              )}
            </div>
          </>
        )}

        {gift.opened && gift.payload && (
          <div className="space-y-6">
            <div className="bounce-in">
              <div className="text-5xl mb-2">🎉</div>
              <h2 className="text-2xl font-bold" style={{ color: theme.colors.accent }}>
                You unwrapped it!
              </h2>
            </div>
            <GiftReveal payload={gift.payload} theme={theme} senderName={gift.senderName} />
            {token && <ReactionRecorder token={token} senderName={gift.senderName} alreadySent={gift.reactionSent && !justOpened} />}
          </div>
        )}

        <Link to="/" className="inline-block mt-8 opacity-40 hover:opacity-80 text-sm">
          Create your own puzzle gift →
        </Link>
      </main>
    </div>
  )
}

export function Unwrap() {
  return (
    <ThemeProvider>
      <UnwrapContent />
    </ThemeProvider>
  )
}
