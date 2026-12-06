import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { ThemePicker } from '../components/ThemePicker'
import { ThemedGiftBox } from '../components/ThemedGiftBox'
import { getTheme } from '../themes'
import { useTheme } from '../components/ThemeProvider'
import { AiRiddleWriter, type DraftRiddle } from '../components/AiRiddleWriter'

interface Layer {
  question: string
  answers: string[]
  hints: string[]
}

export function Create() {
  const navigate = useNavigate()
  const { setThemeId } = useTheme()
  const [step, setStep] = useState(1)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const [senderName, setSenderName] = useState('')
  const [recipientName, setRecipientName] = useState('')
  const [selectedTheme, setSelectedTheme] = useState('classic-holiday')

  const [layers, setLayers] = useState<Layer[]>([
    { question: '', answers: [''], hints: [''] },
  ])

  const [message, setMessage] = useState('')
  const [giftCode, setGiftCode] = useState('')
  const [giftLink, setGiftLink] = useState('')
  const [giftLinkLabel, setGiftLinkLabel] = useState('')
  const [aiFresh, setAiFresh] = useState(false)
  const [imageFile, setImageFile] = useState<File | null>(null)
  const [imagePreview, setImagePreview] = useState<string | null>(null)

  const theme = getTheme(selectedTheme)

  const handleThemeChange = (themeId: string) => {
    setSelectedTheme(themeId)
    setThemeId(themeId)
  }

  const addLayer = () => {
    if (layers.length < 5) {
      setLayers([...layers, { question: '', answers: [''], hints: [''] }])
    }
  }

  const removeLayer = (index: number) => {
    if (layers.length > 1) {
      setLayers(layers.filter((_, i) => i !== index))
    }
  }

  const updateLayer = (index: number, field: keyof Layer, value: string | string[]) => {
    const newLayers = [...layers]
    newLayers[index] = { ...newLayers[index], [field]: value }
    setLayers(newLayers)
  }

  const applyDrafts = (drafts: DraftRiddle[]) => {
    const kept = layers.filter((l) => l.question.trim() || l.answers.some((a) => a.trim()))
    const drafted: Layer[] = drafts.map((d) => ({
      question: d.question,
      answers: d.answers.length ? d.answers : [''],
      hints: [d.hint || ''],
    }))
    setLayers([...kept, ...drafted].slice(0, 5))
    setAiFresh(true)
    setTimeout(() => setAiFresh(false), 2500)
  }

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        setError('Image must be under 5MB')
        return
      }
      if (!['image/jpeg', 'image/png', 'image/gif', 'image/webp'].includes(file.type)) {
        setError('Photo must be a JPEG, PNG, GIF or WebP image')
        return
      }
      setError('')
      setImageFile(file)
      const reader = new FileReader()
      reader.onload = () => setImagePreview(reader.result as string)
      reader.readAsDataURL(file)
    }
  }

  const handleSubmit = async () => {
    setLoading(true)
    setError('')

    try {
      let imageKey: string | undefined

      if (imageFile) {
        const formData = new FormData()
        formData.append('image', imageFile)
        const imgRes = await fetch('/api/images', { method: 'POST', body: formData })
        if (!imgRes.ok) {
          const imgErr = await imgRes.json().catch(() => ({}))
          throw new Error(imgErr.error || 'Failed to upload image')
        }
        const imgData = await imgRes.json()
        imageKey = imgData.imageKey
      }

      const validLayers = layers
        .filter((l) => l.question.trim() && l.answers.some((a) => a.trim()))
        .map((l) => ({
          question: l.question.trim(),
          answers: l.answers.filter((a) => a.trim()),
          hints: l.hints.filter((h) => h.trim()),
        }))

      if (validLayers.length === 0) {
        throw new Error('Add at least one puzzle layer with a question and answer')
      }

      const res = await fetch('/api/gifts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          senderName: senderName.trim() || 'Someone special',
          recipientName: recipientName.trim() || 'You',
          themeId: selectedTheme,
          layers: validLayers,
          payload: {
            message: message.trim(),
            giftCode: giftCode.trim() || undefined,
            giftLink: giftLink.trim() || undefined,
            giftLinkLabel: giftLinkLabel.trim() || undefined,
            imageKey,
          },
        }),
      })

      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || 'Failed to create gift')
      }

      const data = await res.json()
      navigate('/success', {
        state: {
          senderUrl: data.senderUrl,
          recipientUrl: data.recipientUrl,
        },
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen py-8 px-4">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      
      <main id="main-content" className="max-w-2xl mx-auto">
        <Link to="/" className="inline-flex items-center opacity-60 hover:opacity-100 mb-6">
          ← Back home
        </Link>

        <h1 className="text-3xl md:text-4xl font-bold mb-2">Create a Puzzle Gift</h1>
        <p className="opacity-60 mb-8">Wrap your surprise in layers of riddles</p>

        <div className="flex gap-2 mb-8" role="progressbar" aria-valuenow={step} aria-valuemin={1} aria-valuemax={3}>
          {[1, 2, 3].map((s) => (
            <div
              key={s}
              className={`flex-1 h-2 rounded-full transition-colors ${
                s <= step ? '' : 'opacity-20'
              }`}
              style={{ backgroundColor: s <= step ? theme.colors.accent : theme.colors.text }}
            />
          ))}
        </div>

        {error && (
          <div 
            className="rounded-xl p-4 mb-6 border"
            style={{ 
              backgroundColor: 'rgba(239, 68, 68, 0.1)',
              borderColor: 'rgba(239, 68, 68, 0.3)',
              color: '#fca5a5'
            }}
            role="alert"
          >
            {error}
          </div>
        )}

        {step === 1 && (
          <div className="card-festive space-y-6">
            <h2 className="text-xl font-bold">Step 1: Choose Theme & Details</h2>

            <ThemePicker selected={selectedTheme} onSelect={handleThemeChange} />

            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <label htmlFor="senderName" className="block text-sm font-semibold opacity-80 mb-2">
                  Your Name
                </label>
                <input
                  id="senderName"
                  type="text"
                  value={senderName}
                  onChange={(e) => setSenderName(e.target.value)}
                  placeholder="Santa"
                  className="input-festive"
                />
              </div>
              <div>
                <label htmlFor="recipientName" className="block text-sm font-semibold opacity-80 mb-2">
                  Recipient's Name
                </label>
                <input
                  id="recipientName"
                  type="text"
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  placeholder="Their name"
                  className="input-festive"
                />
              </div>
            </div>

            <div className="flex justify-center py-4">
              <ThemedGiftBox
                theme={theme}
                totalLayers={layers.length}
                currentLayer={0}
                size="medium"
              />
            </div>

            <button onClick={() => setStep(2)} className="btn-primary w-full">
              Next: Add Puzzles →
            </button>
          </div>
        )}

        {step === 2 && (
          <div className="card-festive space-y-6">
            <h2 className="text-xl font-bold">Step 2: Puzzle Layers</h2>
            <p className="opacity-60 text-sm">
              Each correct answer unwraps one layer. Add 1-5 riddles about shared memories.
            </p>

            <AiRiddleWriter onDrafted={applyDrafts} />

            <div className="flex items-center gap-3 text-xs uppercase tracking-widest opacity-50" aria-hidden="true">
              <span className="flex-1 h-px" style={{ backgroundColor: 'var(--theme-card-border)' }} />
              or write your own
              <span className="flex-1 h-px" style={{ backgroundColor: 'var(--theme-card-border)' }} />
            </div>

            {layers.map((layer, i) => (
              <fieldset 
                key={i} 
                className={`rounded-xl p-4 space-y-4 ${aiFresh ? 'drop-in' : ''}`}
                style={{ backgroundColor: 'var(--theme-card-bg)', animationDelay: aiFresh ? `${i * 90}ms` : undefined }}
              >
                <legend className="flex justify-between items-center w-full">
                  <span className="font-bold" style={{ color: theme.colors.accent }}>
                    Layer {i + 1}
                  </span>
                  {layers.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeLayer(i)}
                      className="text-red-400 hover:text-red-300 text-sm"
                      aria-label={`Remove layer ${i + 1}`}
                    >
                      Remove
                    </button>
                  )}
                </legend>

                <div>
                  <label htmlFor={`question-${i}`} className="block text-sm font-semibold opacity-80 mb-2">
                    Question / Riddle
                  </label>
                  <input
                    id={`question-${i}`}
                    type="text"
                    value={layer.question}
                    onChange={(e) => updateLayer(i, 'question', e.target.value)}
                    placeholder="What was the name of our childhood pet?"
                    className="input-festive"
                  />
                </div>

                <div>
                  <label htmlFor={`answers-${i}`} className="block text-sm font-semibold opacity-80 mb-2">
                    Accepted Answers (one per line)
                  </label>
                  <textarea
                    id={`answers-${i}`}
                    value={layer.answers.join('\n')}
                    onChange={(e) => updateLayer(i, 'answers', e.target.value.split('\n'))}
                    placeholder="Fluffy&#10;Fluffykins"
                    className="input-festive h-20 resize-none"
                  />
                  <p className="text-xs opacity-40 mt-1">
                    Case & accents don't matter. Add variations if needed.
                  </p>
                </div>

                <div>
                  <label htmlFor={`hint-${i}`} className="block text-sm font-semibold opacity-80 mb-2">
                    Hint (optional)
                  </label>
                  <input
                    id={`hint-${i}`}
                    type="text"
                    value={layer.hints[0] || ''}
                    onChange={(e) => updateLayer(i, 'hints', [e.target.value])}
                    placeholder="It was a golden retriever..."
                    className="input-festive"
                  />
                </div>
              </fieldset>
            ))}

            {layers.length < 5 && (
              <button
                type="button"
                onClick={addLayer}
                className="w-full py-3 border-2 border-dashed rounded-xl opacity-60 hover:opacity-100 transition-opacity"
                style={{ borderColor: 'var(--theme-card-border)' }}
              >
                + Add Another Layer ({5 - layers.length} remaining)
              </button>
            )}

            <div className="flex gap-4">
              <button onClick={() => setStep(1)} className="btn-secondary flex-1">
                ← Back
              </button>
              <button onClick={() => setStep(3)} className="btn-primary flex-1">
                Next: Add Payload →
              </button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="card-festive space-y-6">
            <h2 className="text-xl font-bold">Step 3: The Gift Inside</h2>
            <p className="opacity-60 text-sm">
              This is what they'll see after unwrapping all layers.
            </p>

            <div>
              <label htmlFor="message" className="block text-sm font-semibold opacity-80 mb-2">
                Message <span style={{ color: theme.colors.accent }}>*</span>
              </label>
              <textarea
                id="message"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Happy Holidays! Here's something special for you..."
                className="input-festive h-32 resize-none"
                required
                aria-required="true"
              />
            </div>

            <fieldset className="rounded-xl p-4 space-y-3" style={{ backgroundColor: 'var(--theme-card-bg)' }}>
              <legend className="font-bold text-sm" style={{ color: theme.colors.accent }}>🎟️ Gift link (optional)</legend>
              <div className="grid md:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="giftLinkLabel" className="block text-sm font-semibold opacity-80 mb-2">
                    Label
                  </label>
                  <input
                    id="giftLinkLabel"
                    type="text"
                    value={giftLinkLabel}
                    maxLength={80}
                    onChange={(e) => setGiftLinkLabel(e.target.value)}
                    placeholder="A coffee on me ☕"
                    className="input-festive"
                  />
                </div>
                <div>
                  <label htmlFor="giftCode" className="block text-sm font-semibold opacity-80 mb-2">
                    Code (optional)
                  </label>
                  <input
                    id="giftCode"
                    type="text"
                    value={giftCode}
                    onChange={(e) => setGiftCode(e.target.value)}
                    placeholder="GIFT-CODE-123"
                    className="input-festive"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="giftLink" className="block text-sm font-semibold opacity-80 mb-2">
                  Link
                </label>
                <input
                  id="giftLink"
                  type="url"
                  value={giftLink}
                  onChange={(e) => setGiftLink(e.target.value)}
                  placeholder="https://..."
                  className="input-festive"
                />
              </div>
              <p className="text-xs opacity-50">An e-gift card, tickets, a playlist... Revealed only after the last layer.</p>
            </fieldset>

            <div>
              <label htmlFor="imageUpload" className="block text-sm font-semibold opacity-80 mb-2">
                📸 A photo of you two (optional, max 5MB)
              </label>
              <input
                id="imageUpload"
                type="file"
                accept="image/*"
                onChange={handleImageChange}
                className="input-festive file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold"
                style={{ 
                  ['--file-bg' as string]: theme.colors.accent,
                }}
              />
              {imagePreview && (
                <img
                  src={imagePreview}
                  alt="Preview of uploaded image"
                  className="mt-4 max-h-48 rounded-xl object-cover"
                />
              )}
            </div>

            <div className="flex gap-4">
              <button onClick={() => setStep(2)} className="btn-secondary flex-1">
                ← Back
              </button>
              <button
                onClick={handleSubmit}
                disabled={loading || !message.trim()}
                className="btn-primary flex-1"
                aria-busy={loading}
              >
                {loading ? 'Creating...' : '🎁 Create Gift'}
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  )
}
