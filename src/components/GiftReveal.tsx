import type { Theme } from '../themes'

export interface RevealPayload {
  message: string
  giftCode?: string
  giftLink?: string
  giftLinkLabel?: string
  photoUrl?: string
}

interface Props {
  payload: RevealPayload
  theme: Theme
  senderName: string
}

export function GiftReveal({ payload, theme, senderName }: Props) {
  return (
    <div className="space-y-6" data-testid="gift-reveal">
      {payload.photoUrl && (
        <figure className="polaroid reveal-item" style={{ animationDelay: '150ms' }}>
          <img src={payload.photoUrl} alt={`A photo from ${senderName}`} />
          <figcaption>us ♥</figcaption>
        </figure>
      )}

      <div className="letter-card reveal-item" style={{ animationDelay: '350ms' }}>
        <p className="text-lg whitespace-pre-wrap leading-relaxed">{payload.message}</p>
        <p className="mt-3 text-right font-semibold" style={{ color: theme.colors.accent }}>
          — {senderName}
        </p>
      </div>

      {(payload.giftLink || payload.giftCode) && (
        <div
          className="gift-ticket reveal-item"
          style={{ animationDelay: '550ms', ['--ticket-bg' as string]: `linear-gradient(135deg, color-mix(in srgb, ${theme.colors.primary} 78%, #000), color-mix(in srgb, ${theme.colors.primary} 48%, #000))` }}
          data-testid="gift-ticket"
        >
          <div className="stub" aria-hidden="true">{theme.ribbon.emoji}</div>
          <div className="body">
            <p className="text-xs uppercase tracking-widest opacity-80">Your gift</p>
            <p className="text-xl font-bold leading-tight">{payload.giftLinkLabel || 'Something special'}</p>
            {payload.giftCode && <span className="code">{payload.giftCode}</span>}
            {payload.giftLink && (
              <div className="mt-3">
                <a
                  href={payload.giftLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-block rounded-full px-4 py-2 text-sm font-bold"
                  style={{ background: '#fff', color: '#1f1f1f' }}
                >
                  Open your gift →
                </a>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
