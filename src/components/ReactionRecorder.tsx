import { useEffect, useRef, useState } from 'react'

type Mode = 'video' | 'audio' | 'text'
type Phase = 'idle' | 'countdown' | 'recording' | 'preview' | 'uploading' | 'sent'

const MAX_SECONDS = 15
const MAX_BYTES = 5.5 * 1024 * 1024

const VIDEO_TYPES = ['video/mp4;codecs=avc1,mp4a', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
const AUDIO_TYPES = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm']

export function pickMimeType(mode: 'video' | 'audio'): string | undefined {
  if (typeof MediaRecorder === 'undefined') return undefined
  const list = mode === 'video' ? VIDEO_TYPES : AUDIO_TYPES
  // Chrome prefers webm; Safari only supports mp4. Take the first supported.
  const ordered = mode === 'video' ? [...list.filter((t) => t.includes('webm')), ...list.filter((t) => t.includes('mp4'))] : list
  return ordered.find((t) => {
    try {
      return MediaRecorder.isTypeSupported(t)
    } catch {
      return false
    }
  })
}

interface Props {
  token: string
  senderName: string
  alreadySent?: boolean
}

export function ReactionRecorder({ token, senderName, alreadySent }: Props) {
  const canRecord = typeof window !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined'
  const [mode, setMode] = useState<Mode>(canRecord ? 'video' : 'text')
  const [phase, setPhase] = useState<Phase>(alreadySent ? 'sent' : 'idle')
  const [count, setCount] = useState(3)
  const [elapsed, setElapsed] = useState(0)
  const [note, setNote] = useState('')
  const [text, setText] = useState('')
  const [blob, setBlob] = useState<Blob | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [open, setOpen] = useState(false)

  const streamRef = useRef<MediaStream | null>(null)
  const recRef = useRef<MediaRecorder | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const liveRef = useRef<HTMLVideoElement | null>(null)
  const timerRef = useRef<number | null>(null)

  const stopStream = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
  }

  useEffect(() => () => {
    stopStream()
    if (timerRef.current) window.clearInterval(timerRef.current)
  }, [])

  useEffect(() => {
    if (liveRef.current && streamRef.current && (phase === 'countdown' || phase === 'recording' || phase === 'idle')) {
      liveRef.current.srcObject = streamRef.current
    }
  }, [phase, mode])

  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl)
  }, [previewUrl])

  const resetPreview = () => {
    setBlob(null)
    if (previewUrl) URL.revokeObjectURL(previewUrl)
    setPreviewUrl(null)
  }

  const openCamera = async (m: 'video' | 'audio') => {
    setNote('')
    try {
      stopStream()
      streamRef.current = await navigator.mediaDevices.getUserMedia(
        m === 'video' ? { video: { facingMode: 'user', width: { ideal: 720 }, height: { ideal: 960 } }, audio: true } : { audio: true }
      )
      if (liveRef.current) liveRef.current.srcObject = streamRef.current
      return true
    } catch {
      setNote("We couldn't reach your camera or mic, so you can send a note instead 💌")
      setMode('text')
      return false
    }
  }

  const start = async () => {
    if (mode === 'text') return
    resetPreview()
    const ok = streamRef.current ? true : await openCamera(mode)
    if (!ok) return
    setPhase('countdown')
    setCount(3)
    let c = 3
    const cd = window.setInterval(() => {
      c -= 1
      setCount(c)
      if (c <= 0) {
        window.clearInterval(cd)
        beginRecording()
      }
    }, 800)
  }

  const beginRecording = () => {
    const stream = streamRef.current
    if (!stream) return
    const mimeType = pickMimeType(mode as 'video' | 'audio')
    let rec: MediaRecorder
    try {
      rec = new MediaRecorder(stream, {
        ...(mimeType ? { mimeType } : {}),
        videoBitsPerSecond: 1_200_000,
        audioBitsPerSecond: 96_000,
      })
    } catch {
      setNote('Recording is not supported in this browser. Send a note instead 💌')
      setMode('text')
      setPhase('idle')
      return
    }
    chunksRef.current = []
    rec.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunksRef.current.push(e.data)
    }
    rec.onstop = () => {
      const type = (rec.mimeType || mimeType || (mode === 'video' ? 'video/webm' : 'audio/webm')).split(';')[0]
      const out = new Blob(chunksRef.current, { type })
      setBlob(out)
      setPreviewUrl(URL.createObjectURL(out))
      setPhase('preview')
      stopStream()
    }
    recRef.current = rec
    rec.start(250)
    setElapsed(0)
    setPhase('recording')
    const startedAt = Date.now()
    timerRef.current = window.setInterval(() => {
      const s = (Date.now() - startedAt) / 1000
      setElapsed(s)
      if (s >= MAX_SECONDS) stop()
    }, 200)
  }

  const stop = () => {
    if (timerRef.current) window.clearInterval(timerRef.current)
    timerRef.current = null
    if (recRef.current && recRef.current.state !== 'inactive') recRef.current.stop()
  }

  const retake = async () => {
    resetPreview()
    setPhase('idle')
    if (mode !== 'text') await openCamera(mode)
  }

  const send = async () => {
    setNote('')
    const form = new FormData()
    form.append('kind', mode)
    if (mode === 'text') {
      if (!text.trim()) return
      form.append('text', text.trim())
    } else {
      if (!blob) return
      if (blob.size > MAX_BYTES) {
        setNote('That clip is a little too big. Try a shorter take.')
        return
      }
      const ext = blob.type.includes('mp4') ? 'mp4' : 'webm'
      form.append('file', blob, `reaction.${ext}`)
    }
    setPhase('uploading')
    try {
      const res = await fetch(`/api/gifts/recipient/${token}/reaction`, { method: 'POST', body: form })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Could not send your reaction')
      setPhase('sent')
      stopStream()
    } catch (err) {
      setNote(err instanceof Error ? err.message : 'Could not send your reaction')
      setPhase(mode === 'text' ? 'idle' : 'preview')
    }
  }

  const switchMode = async (m: Mode) => {
    if (phase === 'recording' || phase === 'countdown' || phase === 'uploading') return
    resetPreview()
    setPhase('idle')
    setMode(m)
    stopStream()
    if (m !== 'text') await openCamera(m)
  }

  const openPanel = async () => {
    setOpen(true)
    if (mode !== 'text') await openCamera(mode)
  }

  if (phase === 'sent') {
    return (
      <div className="card-festive bounce-in text-center" data-testid="reaction-sent">
        <div className="text-4xl mb-2">💌</div>
        <h3 className="text-xl font-bold mb-1">Reaction sent!</h3>
        <p className="opacity-70 text-sm">{senderName} will see it on their gift dashboard.</p>
        {!alreadySent && (
          <button type="button" className="text-sm opacity-60 hover:opacity-100 mt-3" onClick={() => { setPhase('idle'); setOpen(true) }}>
            Record a new one instead
          </button>
        )}
      </div>
    )
  }

  if (!open) {
    return (
      <div className="card-festive text-center reveal-item" style={{ animationDelay: '800ms' }}>
        <p className="text-lg font-bold mb-1">Show {senderName} how it felt</p>
        <p className="opacity-70 text-sm mb-4">Send a 15-second video selfie, a voice clip, or a note back.</p>
        <button type="button" className="btn-primary" onClick={openPanel} data-testid="open-reaction">
          🎥 Send your reaction
        </button>
      </div>
    )
  }

  const pct = Math.min(100, (elapsed / MAX_SECONDS) * 100)

  return (
    <div className="card-festive space-y-4 drop-in" data-testid="reaction-recorder">
      <h3 className="text-xl font-bold">Send your reaction</h3>
      <div className="seg-tabs" role="group" aria-label="Reaction type">
        <button type="button" aria-pressed={mode === 'video'} onClick={() => switchMode('video')} disabled={!canRecord}>🎥 Video</button>
        <button type="button" aria-pressed={mode === 'audio'} onClick={() => switchMode('audio')} disabled={!canRecord}>🎙️ Voice</button>
        <button type="button" aria-pressed={mode === 'text'} onClick={() => switchMode('text')}>💌 Note</button>
      </div>

      {note && <p className="text-sm" role="status" style={{ color: 'var(--theme-accent)' }}>{note}</p>}

      {mode === 'video' && (
        <div className="reaction-stage" style={{ maxWidth: 320 }}>
          {phase === 'preview' && previewUrl ? (
            <video key={previewUrl} src={previewUrl} controls playsInline data-testid="reaction-preview" />
          ) : (
            <video ref={liveRef} autoPlay muted playsInline className="mirror" />
          )}
          {phase === 'recording' && (
            <span className="reaction-badge"><span className="rec-dot" style={{ color: '#ef4444' }}>●</span> REC {Math.ceil(MAX_SECONDS - elapsed)}s</span>
          )}
          {phase === 'countdown' && <div className="countdown-big" aria-live="assertive">{count > 0 ? count : '🎬'}</div>}
          {phase === 'recording' && (
            <div className="absolute bottom-0 left-0 right-0 p-3"><div className="progress-ring"><div style={{ width: `${pct}%` }} /></div></div>
          )}
        </div>
      )}

      {mode === 'audio' && (
        <div className="rounded-2xl p-6 text-center" style={{ background: 'var(--theme-card-bg)', border: '1px solid var(--theme-card-border)' }}>
          {phase === 'preview' && previewUrl ? (
            <audio src={previewUrl} controls className="w-full" data-testid="reaction-preview" />
          ) : (
            <>
              <div className={`text-5xl ${phase === 'recording' ? 'rec-dot' : ''}`}>🎙️</div>
              <p className="text-sm opacity-70 mt-2">
                {phase === 'countdown' ? `Starting in ${count}…` : phase === 'recording' ? `Recording… ${Math.ceil(MAX_SECONDS - elapsed)}s left` : 'Up to 15 seconds'}
              </p>
              {phase === 'recording' && <div className="progress-ring mt-3"><div style={{ width: `${pct}%` }} /></div>}
            </>
          )}
        </div>
      )}

      {mode === 'text' && (
        <div>
          <label htmlFor="reaction-text" className="sr-only">Your note</label>
          <textarea
            id="reaction-text"
            value={text}
            maxLength={1000}
            onChange={(e) => setText(e.target.value)}
            placeholder={`Dear ${senderName}…`}
            className="input-festive h-28 resize-none"
          />
        </div>
      )}

      <div className="flex flex-wrap items-center justify-center gap-3">
        {mode !== 'text' && (phase === 'idle' || phase === 'countdown') && (
          <button type="button" className="rec-btn" aria-label="Start recording" onClick={start} disabled={phase === 'countdown'} data-testid="rec-start" />
        )}
        {mode !== 'text' && phase === 'recording' && (
          <button type="button" className="rec-btn stop" aria-label="Stop recording" onClick={stop} data-testid="rec-stop" />
        )}
        {mode !== 'text' && phase === 'preview' && (
          <>
            <button type="button" className="btn-secondary" onClick={retake}>↺ Retake</button>
            <button type="button" className="btn-primary" onClick={send} data-testid="reaction-send">💌 Send to {senderName}</button>
          </>
        )}
        {mode === 'text' && (
          <button type="button" className="btn-primary w-full" onClick={send} disabled={!text.trim() || phase === 'uploading'} data-testid="reaction-send">
            💌 Send note to {senderName}
          </button>
        )}
        {phase === 'uploading' && <p className="text-sm opacity-70" role="status">Sending…</p>}
      </div>
    </div>
  )
}
