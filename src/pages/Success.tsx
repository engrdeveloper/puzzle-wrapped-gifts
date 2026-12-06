import { useLocation, Link, Navigate } from 'react-router-dom'
import { useState } from 'react'

interface SuccessState {
  senderUrl: string
  recipientUrl: string
}

export function Success() {
  const location = useLocation()
  const state = location.state as SuccessState | null
  const [copiedRecipient, setCopiedRecipient] = useState(false)
  const [copiedSender, setCopiedSender] = useState(false)

  if (!state) {
    return <Navigate to="/" replace />
  }

  const baseUrl = window.location.origin
  const recipientFullUrl = baseUrl + state.recipientUrl
  const senderFullUrl = baseUrl + state.senderUrl

  const copyToClipboard = async (url: string, type: 'recipient' | 'sender') => {
    await navigator.clipboard.writeText(url)
    if (type === 'recipient') {
      setCopiedRecipient(true)
      setTimeout(() => setCopiedRecipient(false), 2000)
    } else {
      setCopiedSender(true)
      setTimeout(() => setCopiedSender(false), 2000)
    }
  }

  return (
    <div className="min-h-screen py-8 px-4">
      <div className="max-w-lg mx-auto text-center">
        <div className="text-8xl mb-6 bounce-in">🎁</div>
        
        <h1 className="text-3xl md:text-4xl font-bold mb-4" style={{ color: 'var(--theme-accent)' }}>
          Your Gift is Ready!
        </h1>
        
        <p className="text-lg mb-8 opacity-80">
          Share the recipient link to let them start unwrapping.
          Keep your sender link to track their progress.
        </p>

        <div className="space-y-6">
          <div className="card-festive text-left">
            <div className="flex items-center gap-2 mb-3">
              <span className="text-2xl">🎀</span>
              <h2 className="font-bold text-lg">Recipient Link</h2>
            </div>
            <p className="text-sm opacity-60 mb-3">
              Share this with the person receiving the gift
            </p>
            <div className="flex gap-2">
              <input
                type="text"
                readOnly
                value={recipientFullUrl}
                className="input-festive flex-1 text-sm"
                aria-label="Recipient link"
              />
              <button
                onClick={() => copyToClipboard(recipientFullUrl, 'recipient')}
                className="btn-primary whitespace-nowrap"
                aria-label={copiedRecipient ? 'Copied' : 'Copy recipient link'}
              >
                {copiedRecipient ? '✓ Copied!' : '📋 Copy'}
              </button>
            </div>
          </div>

          <div className="card-festive text-left">
            <div className="flex items-center gap-2 mb-3">
              <span className="text-2xl">📊</span>
              <h2 className="font-bold text-lg">Your Dashboard</h2>
            </div>
            <p className="text-sm opacity-60 mb-3">
              Keep this link private - track progress and edit before they start
            </p>
            <div className="flex gap-2">
              <input
                type="text"
                readOnly
                value={senderFullUrl}
                className="input-festive flex-1 text-sm"
                aria-label="Sender dashboard link"
              />
              <button
                onClick={() => copyToClipboard(senderFullUrl, 'sender')}
                className="btn-secondary whitespace-nowrap"
                aria-label={copiedSender ? 'Copied' : 'Copy dashboard link'}
              >
                {copiedSender ? '✓ Copied!' : '📋 Copy'}
              </button>
            </div>
          </div>
        </div>

        <div className="mt-8 flex flex-col sm:flex-row gap-4 justify-center">
          <Link to={state.senderUrl} className="btn-primary">
            📊 View Dashboard
          </Link>
          <Link to="/create" className="btn-secondary">
            🎁 Create Another
          </Link>
        </div>

        <Link to="/" className="inline-block mt-8 text-sm opacity-50 hover:opacity-80">
          ← Back to home
        </Link>
      </div>
    </div>
  )
}
