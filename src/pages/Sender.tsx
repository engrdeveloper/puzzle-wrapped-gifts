import { useState, useEffect } from 'react'
import { useParams, Link } from 'react-router-dom'
import { ThemedGiftBox } from '../components/ThemedGiftBox'
import { ThemePicker } from '../components/ThemePicker'
import { ThemeProvider, useTheme } from '../components/ThemeProvider'
import { getTheme, Theme } from '../themes'

interface SenderGiftData {
  id: string
  senderName: string
  recipientName: string
  themeId: string
  totalLayers: number
  currentLayer: number
  opened: boolean
  createdAt: string
  guessCount: number
  recipientUrl: string
  layers: { question: string; hints: string[]; hintsUsed?: number }[]
  payload: {
    message: string
    giftCode?: string
    giftLink?: string
    giftLinkLabel?: string
    photoUrl?: string
  }
  reaction: {
    kind: 'video' | 'audio' | 'text'
    contentType: string
    text?: string
    createdAt: string
    mediaUrl?: string
  } | null
}

function SenderContent() {
  const { token } = useParams<{ token: string }>()
  const { setThemeId } = useTheme()
  const [gift, setGift] = useState<SenderGiftData | null>(null)
  const [theme, setTheme] = useState<Theme>(getTheme('classic-holiday'))
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)
  const [editMessage, setEditMessage] = useState('')
  const [editTheme, setEditTheme] = useState('classic-holiday')
  const [saving, setSaving] = useState(false)
  const [saveNote, setSaveNote] = useState('')

  useEffect(() => {
    fetchGift()
    const interval = setInterval(fetchGift, 5000)
    return () => clearInterval(interval)
  }, [token])

  const fetchGift = async () => {
    try {
      const res = await fetch(`/api/gifts/sender/${token}`)
      if (!res.ok) {
        if (res.status === 404) {
          setError('Gift not found')
        } else {
          throw new Error('Failed to load gift')
        }
        return
      }
      const data = await res.json()
      setGift(data)
      setEditMessage(data.payload?.message ?? '')
      setEditTheme(data.themeId)
      const giftTheme = getTheme(data.themeId)
      setTheme(giftTheme)
      setThemeId(data.themeId)
    } catch {
      setError('Something went wrong')
    } finally {
      setLoading(false)
    }
  }

  const saveEdits = async () => {
    if (!token || !editMessage.trim()) return
    setSaving(true)
    setSaveNote('')
    try {
      const res = await fetch(`/api/gifts/sender/${token}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          themeId: editTheme,
          payload: { message: editMessage.trim() },
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Could not save')
      setSaveNote('Saved')
      await fetchGift()
    } catch (err) {
      setSaveNote(err instanceof Error ? err.message : 'Could not save')
    } finally {
      setSaving(false)
    }
  }

  const copyLink = async () => {
    if (!gift) return
    const url = window.location.origin + gift.recipientUrl
    await navigator.clipboard.writeText(url)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="animate-bounce text-6xl mb-4">📊</div>
          <p className="opacity-60">Loading gift status...</p>
        </div>
      </div>
    )
  }

  if (error) {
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

  const progress = (gift.currentLayer / gift.totalLayers) * 100
  const hasStarted = gift.currentLayer > 0 || gift.opened

  return (
    <div className="min-h-screen py-8 px-4">
      <main className="max-w-2xl mx-auto">
        <Link to="/" className="inline-flex items-center opacity-60 hover:opacity-100 mb-6">
          ← Back home
        </Link>

        <div className="card-festive mb-6">
          <div className="flex flex-col md:flex-row gap-6 items-center">
            <ThemedGiftBox
              theme={theme}
              totalLayers={gift.totalLayers}
              currentLayer={gift.currentLayer}
              size="small"
            />

            <div className="flex-1 text-center md:text-left">
              <h1 className="text-2xl font-bold mb-1">
                Gift for {gift.recipientName}
              </h1>
              <p className="opacity-60 mb-2">from {gift.senderName}</p>
              <p className="text-sm opacity-40 mb-4">Theme: {theme.name}</p>

              {gift.opened ? (
                <div 
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-full"
                  style={{ 
                    backgroundColor: 'rgba(34, 197, 94, 0.2)',
                    color: '#4ade80'
                  }}
                >
                  <span className="text-xl">🎉</span>
                  <span className="font-semibold">Fully Unwrapped!</span>
                </div>
              ) : hasStarted ? (
                <div 
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-full"
                  style={{ 
                    backgroundColor: 'rgba(234, 179, 8, 0.2)',
                    color: '#facc15'
                  }}
                >
                  <span className="text-xl">🎁</span>
                  <span className="font-semibold">In Progress</span>
                </div>
              ) : (
                <div 
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-full"
                  style={{ backgroundColor: 'var(--theme-card-bg)' }}
                >
                  <span className="text-xl">⏳</span>
                  <span className="font-semibold opacity-60">Waiting to be opened</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {gift.reaction ? (
          <div className="card-festive mb-6 drop-in" data-testid="sender-reaction" style={{ borderColor: theme.colors.accent }}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold">💌 {gift.recipientName}'s reaction</h2>
              <span className="text-xs opacity-60">{new Date(gift.reaction.createdAt).toLocaleString()}</span>
            </div>
            {gift.reaction.kind === 'video' && gift.reaction.mediaUrl && (
              <div className="reaction-stage" style={{ maxWidth: 340 }}>
                <video key={gift.reaction.mediaUrl} src={gift.reaction.mediaUrl} controls playsInline preload="metadata" data-testid="sender-reaction-video" />
              </div>
            )}
            {gift.reaction.kind === 'audio' && gift.reaction.mediaUrl && (
              <div className="rounded-2xl p-5 text-center" style={{ background: 'var(--theme-card-bg)' }}>
                <div className="text-4xl mb-2">🎙️</div>
                <audio key={gift.reaction.mediaUrl} src={gift.reaction.mediaUrl} controls className="w-full" data-testid="sender-reaction-audio" />
              </div>
            )}
            {gift.reaction.kind === 'text' && (
              <div className="letter-card">
                <p className="text-lg whitespace-pre-wrap" data-testid="sender-reaction-text">{gift.reaction.text}</p>
                <p className="mt-3 text-right font-semibold" style={{ color: theme.colors.accent }}>— {gift.recipientName}</p>
              </div>
            )}
          </div>
        ) : gift.opened ? (
          <div className="card-festive mb-6 text-center">
            <p className="opacity-70">💭 {gift.recipientName} unwrapped it! Their reaction will appear here if they send one.</p>
          </div>
        ) : null}

        <div className="card-festive mb-6">
          <h2 className="text-lg font-bold mb-4">Share Link</h2>
          <div className="flex gap-2">
            <label htmlFor="share-link" className="sr-only">Recipient share link</label>
            <input
              id="share-link"
              type="text"
              readOnly
              value={window.location.origin + gift.recipientUrl}
              className="input-festive flex-1 text-sm"
            />
            <button 
              onClick={copyLink} 
              className="btn-primary whitespace-nowrap"
              aria-label={copied ? 'Link copied' : 'Copy link to clipboard'}
            >
              {copied ? '✓ Copied!' : '📋 Copy'}
            </button>
          </div>
        </div>

        <div className="card-festive mb-6">
          <h2 className="text-lg font-bold mb-4">Progress</h2>

          <div className="mb-4">
            <div className="flex justify-between text-sm mb-2">
              <span className="opacity-60">Layers Unwrapped</span>
              <span className="font-bold">
                {gift.currentLayer} / {gift.totalLayers}
              </span>
            </div>
            <div 
              className="h-4 rounded-full overflow-hidden"
              style={{ backgroundColor: 'var(--theme-card-bg)' }}
              role="progressbar"
              aria-valuenow={gift.currentLayer}
              aria-valuemin={0}
              aria-valuemax={gift.totalLayers}
            >
              <div
                className="h-full transition-all duration-500"
                style={{ 
                  width: `${progress}%`,
                  background: `linear-gradient(90deg, ${theme.colors.accent}, ${theme.colors.primary})`
                }}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 text-center">
            <div 
              className="rounded-xl p-4"
              style={{ backgroundColor: 'var(--theme-card-bg)' }}
            >
              <p 
                className="text-2xl font-bold"
                style={{ color: theme.colors.accent }}
              >
                {gift.guessCount}
              </p>
              <p className="text-sm opacity-60">Total Guesses</p>
            </div>
            <div 
              className="rounded-xl p-4"
              style={{ backgroundColor: 'var(--theme-card-bg)' }}
            >
              <p 
                className="text-2xl font-bold"
                style={{ color: theme.colors.accent }}
              >
                {new Date(gift.createdAt).toLocaleDateString()}
              </p>
              <p className="text-sm opacity-60">Created</p>
            </div>
          </div>
        </div>

        <div className="card-festive mb-6">
          <h2 className="text-lg font-bold mb-4">Puzzle Layers</h2>
          <div className="space-y-3">
            {gift.layers.map((layer, i) => (
              <div
                key={i}
                className="p-4 rounded-xl transition-colors"
                style={{
                  backgroundColor: i < gift.currentLayer
                    ? 'rgba(34, 197, 94, 0.15)'
                    : i === gift.currentLayer && !gift.opened
                      ? 'rgba(234, 179, 8, 0.15)'
                      : 'var(--theme-card-bg)',
                  borderLeft: `4px solid ${
                    i < gift.currentLayer
                      ? '#22c55e'
                      : i === gift.currentLayer && !gift.opened
                        ? '#eab308'
                        : 'transparent'
                  }`
                }}
              >
                <div className="flex items-center gap-3">
                  <span className="text-2xl" aria-hidden="true">
                    {i < gift.currentLayer ? '✅' : i === gift.currentLayer && !gift.opened ? '🔓' : '🔒'}
                  </span>
                  <div>
                    <p className="font-semibold">
                      Layer {i + 1}
                      <span className="sr-only">
                        {i < gift.currentLayer ? ' - completed' : i === gift.currentLayer && !gift.opened ? ' - in progress' : ' - locked'}
                      </span>
                    </p>
                    <p className="text-sm opacity-60">{layer.question}</p>
                    {(layer.hintsUsed ?? 0) > 0 && (
                      <p className="text-xs mt-1" style={{ color: theme.colors.accent }}>💡 {layer.hintsUsed} hint{layer.hintsUsed === 1 ? '' : 's'} used</p>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="card-festive">
          <h2 className="text-lg font-bold mb-4">Gift Payload</h2>
          <div 
            className="rounded-xl p-4 space-y-3"
            style={{ backgroundColor: 'var(--theme-card-bg)' }}
          >
            <div>
              <p className="text-sm opacity-40 mb-1">Message</p>
              <p className="opacity-80 whitespace-pre-wrap">{gift.payload.message}</p>
            </div>
            {gift.payload.giftLinkLabel && (
              <div>
                <p className="text-sm opacity-40 mb-1">Gift Label</p>
                <p className="opacity-80">{gift.payload.giftLinkLabel}</p>
              </div>
            )}
            {gift.payload.giftCode && (
              <div>
                <p className="text-sm opacity-40 mb-1">Gift Code</p>
                <p 
                  className="font-mono"
                  style={{ color: theme.colors.accent }}
                >
                  {gift.payload.giftCode}
                </p>
              </div>
            )}
            {gift.payload.giftLink && (
              <div>
                <p className="text-sm opacity-40 mb-1">Gift Link</p>
                <a
                  href={gift.payload.giftLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:underline break-all"
                  style={{ color: theme.colors.accent }}
                >
                  {gift.payload.giftLink}
                </a>
              </div>
            )}
            {gift.payload.photoUrl && (
              <div>
                <p className="text-sm opacity-40 mb-1">Photo</p>
                <img
                  src={gift.payload.photoUrl}
                  alt="Gift"
                  className="rounded-xl max-h-48 object-cover"
                />
              </div>
            )}
          </div>
        </div>

        {!hasStarted && (
          <div className="card-festive mt-6 space-y-4">
            <h2 className="text-lg font-bold">Edit before it's opened</h2>
            <ThemePicker selected={editTheme} onSelect={setEditTheme} />
            <div>
              <label htmlFor="edit-message" className="block text-sm font-semibold opacity-80 mb-2">
                Message
              </label>
              <textarea
                id="edit-message"
                value={editMessage}
                onChange={(e) => setEditMessage(e.target.value)}
                className="input-festive h-28 resize-none"
              />
            </div>
            <button
              type="button"
              onClick={saveEdits}
              disabled={saving || !editMessage.trim()}
              className="btn-primary"
            >
              {saving ? 'Saving...' : 'Save changes'}
            </button>
            {saveNote && <p className="text-sm opacity-70">{saveNote}</p>}
          </div>
        )}
      </main>
    </div>
  )
}

export function Sender() {
  return (
    <ThemeProvider>
      <SenderContent />
    </ThemeProvider>
  )
}
