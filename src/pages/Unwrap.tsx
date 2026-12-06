import { useState, useEffect } from 'react'
import { useParams, Link } from 'react-router-dom'
import { ThemedGiftBox } from '../components/ThemedGiftBox'
import { ThemedConfetti } from '../components/ThemedConfetti'
import { ThemeProvider, useTheme } from '../components/ThemeProvider'
import { getTheme, Theme } from '../themes'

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
  payload: {
    message: string
    giftCode?: string
    giftLink?: string
    imageKey?: string
  } | null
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
  const [showHint, setShowHint] = useState(false)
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
        setShowHint(false)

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
                    hints: data.hints,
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

              {gift.hints && gift.hints.length > 0 && gift.hints[0] && (
                <div className="mt-4">
                  {showHint ? (
                    <p style={{ color: theme.colors.accent }} className="text-sm">
                      💡 {gift.hints[0]}
                    </p>
                  ) : (
                    <button
                      onClick={() => setShowHint(true)}
                      className="opacity-40 text-sm hover:opacity-60"
                    >
                      Need a hint?
                    </button>
                  )}
                </div>
              )}

              {wrongAnswer && (
                <p className="mt-4 text-sm" style={{ color: '#f87171' }} role="alert">
                  That's not quite right. Try again!
                </p>
              )}
            </div>
          </>
        )}

        {gift.opened && gift.payload && (
          <div className="card-festive bounce-in">
            <div className="text-5xl mb-4">🎉</div>
            <h2 
              className="text-2xl font-bold mb-4"
              style={{ color: theme.colors.accent }}
            >
              You unwrapped it!
            </h2>

            {gift.payload.imageKey && (
              <img
                src={`/api/images/${gift.payload.imageKey}`}
                alt="Gift"
                className="rounded-xl mb-4 max-h-64 mx-auto object-cover"
              />
            )}

            <p className="text-lg mb-6 whitespace-pre-wrap">{gift.payload.message}</p>

            {gift.payload.giftCode && (
              <div 
                className="rounded-xl p-4 mb-4"
                style={{ backgroundColor: 'var(--theme-card-bg)' }}
              >
                <p className="text-sm opacity-60 mb-1">Gift Code</p>
                <p 
                  className="font-mono text-xl font-bold"
                  style={{ color: theme.colors.accent }}
                >
                  {gift.payload.giftCode}
                </p>
              </div>
            )}

            {gift.payload.giftLink && (
              <a
                href={gift.payload.giftLink}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-primary inline-block"
              >
                🔗 Open Gift Link
              </a>
            )}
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
