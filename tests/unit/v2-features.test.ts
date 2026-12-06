import { describe, it, expect, beforeEach, vi } from 'vitest'

vi.mock('@netlify/blobs', async () => await import('./blobs-mock'))

import { resetStores, stores, consistencies } from './blobs-mock'
import app, { setAiCompleter, resetRateLimits, toRecipientView, buildDemoGift } from '../../netlify/server/index'
import {
  CAPS,
  checkAiCaps,
  nextHintLevel,
  sanitizeHint,
  hintLeaksAnswer,
  parseRiddles,
  validateReaction,
  validatePhoto,
  canServePhoto,
  dayKey,
  baseMime,
  DEMO_HINTS,
} from '../../netlify/server/lib/features'

const SECRET_MESSAGE = 'Meet me at the oak tree'
const SECRET_CODE = 'SAMPLE-COFFEE-42'
const SECRET_LINK = 'https://example.com/coffee-gift'
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0, 1, 2, 3, 4])

async function call(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
  const init: RequestInit = { method, headers: { ...headers } }
  if (body instanceof FormData) init.body = body
  else if (body !== undefined) {
    init.body = JSON.stringify(body)
    ;(init.headers as Record<string, string>)['content-type'] = 'application/json'
  }
  const res = await app.request(`http://localhost${path}`, init)
  const text = await res.text()
  let json: any = null
  try { json = JSON.parse(text) } catch { /* binary */ }
  return { status: res.status, json, text, res }
}

async function uploadPhoto() {
  const fd = new FormData()
  fd.append('image', new File([PNG], 'us.png', { type: 'image/png' }))
  const r = await call('POST', '/api/images', fd)
  expect(r.status).toBe(200)
  return r.json.imageKey as string
}

async function createGift(withPhoto = true) {
  const imageKey = withPhoto ? await uploadPhoto() : undefined
  const r = await call('POST', '/api/gifts', {
    senderName: 'Ada',
    recipientName: 'Grace',
    themeId: 'neon-arcade',
    layers: [
      { question: 'Where was our first date?', answers: ['Taco truck'], hints: [] },
      { question: 'Our dog?', answers: ['Biscuit'], hints: ['Sounds like a snack'] },
    ],
    payload: { message: SECRET_MESSAGE, giftCode: SECRET_CODE, giftLink: SECRET_LINK, giftLinkLabel: 'A coffee on me ☕', imageKey },
  })
  expect(r.status).toBe(200)
  return {
    recipient: r.json.recipientUrl.split('/').pop() as string,
    sender: r.json.senderUrl.split('/').pop() as string,
    imageKey,
  }
}

async function unwrapAll(token: string) {
  await call('POST', `/api/gifts/recipient/${token}/guess`, { answer: 'taco truck!' })
  const r = await call('POST', `/api/gifts/recipient/${token}/guess`, { answer: 'BISCUIT' })
  expect(r.json.opened).toBe(true)
  return r
}

function assertNoSecret(text: string, extra: string[] = []) {
  for (const s of ['tacotruck', 'biscuit', 'Taco truck', 'Biscuit', SECRET_MESSAGE, SECRET_CODE, SECRET_LINK, 'normalizedAnswers', ...extra]) {
    expect(text).not.toContain(s)
  }
}

beforeEach(() => {
  resetStores()
  resetRateLimits()
  setAiCompleter(null)
})

describe('cap logic', () => {
  it('blocks when the global daily cap is reached', () => {
    expect(checkAiCaps({ globalCount: CAPS.globalAiPerDay - 1 }).allowed).toBe(true)
    expect(checkAiCaps({ globalCount: CAPS.globalAiPerDay })).toEqual({ allowed: false, reason: 'global' })
  })
  it('blocks a visitor after their hourly allowance', () => {
    expect(checkAiCaps({ globalCount: 0, visitorCount: 2, visitorLimit: 3 }).allowed).toBe(true)
    expect(checkAiCaps({ globalCount: 0, visitorCount: 3, visitorLimit: 3 })).toEqual({ allowed: false, reason: 'visitor' })
  })
  it('caps riddle drafts at 3 per IP per hour, then falls back gracefully', async () => {
    const ai = vi.fn(async () => JSON.stringify({ riddles: [{ question: 'Where did tacos taste best?', answers: ['Lahore'], hint: 'A city' }] }))
    setAiCompleter(ai)
    const headers = { 'x-nf-client-connection-ip': '1.2.3.4' }
    for (let i = 0; i < 3; i++) {
      const r = await call('POST', '/api/ai/riddles', { memories: ['taco truck in Lahore'] }, headers)
      expect(r.status).toBe(200)
      expect(r.json.riddles[0].answers).toEqual(['Lahore'])
      expect(r.json.remaining).toBe(2 - i)
    }
    const capped = await call('POST', '/api/ai/riddles', { memories: ['taco truck in Lahore'] }, headers)
    expect(capped.status).toBe(429)
    expect(capped.json.capped).toBe(true)
    expect(capped.json.message).toMatch(/by hand/)
    expect(ai).toHaveBeenCalledTimes(3)
    // Another visitor is still allowed.
    const other = await call('POST', '/api/ai/riddles', { memories: ['x'] }, { 'x-nf-client-connection-ip': '5.6.7.8' })
    expect(other.status).toBe(200)
  })
  it('stops all AI calls once the global daily cap is hit', async () => {
    const ai = vi.fn(async () => 'hint')
    setAiCompleter(ai)
    stores.set('ai-usage', new Map([[dayKey(), { data: JSON.stringify({ count: CAPS.globalAiPerDay }) }]]))
    const r = await call('POST', '/api/ai/riddles', { memories: ['a'] })
    expect(r.status).toBe(429)
    const g = await createGift(false)
    const h = await call('POST', `/api/gifts/recipient/${g.recipient}/hint`)
    expect(h.status).toBe(200)
    expect(h.json.resting).toBe(true)
    expect(ai).not.toHaveBeenCalled()
  })
  it('returns a friendly message when the AI errors', async () => {
    setAiCompleter(async () => { throw new Error('boom') })
    const r = await call('POST', '/api/ai/riddles', { memories: ['a'] })
    expect(r.status).toBe(502)
    expect(r.json.message).toMatch(/manual riddles still work/)
    const g = await createGift(false)
    const h = await call('POST', `/api/gifts/recipient/${g.recipient}/hint`)
    expect(h.json.resting).toBe(true)
    expect(h.json.hints).toEqual([])
  })
  it('rejects empty memories without calling AI', async () => {
    const ai = vi.fn(async () => '{}')
    setAiCompleter(ai)
    const r = await call('POST', '/api/ai/riddles', { memories: ['   '] })
    expect(r.status).toBe(400)
    expect(ai).not.toHaveBeenCalled()
  })
})

describe('hint level progression', () => {
  it('goes 1 -> 2 -> 3 then stops', () => {
    expect(nextHintLevel(0)).toBe(1)
    expect(nextHintLevel(1)).toBe(2)
    expect(nextHintLevel(2)).toBe(3)
    expect(nextHintLevel(3)).toBeNull()
  })
  it('serves 3 hints per layer, max, uses the sender hint as level 1, and caches AI hints', async () => {
    const ai = vi.fn(async (msgs: { content: string }[], _opts: { maxTokens: number }) => `AI hint for: ${msgs[1].content.match(/level (\d)/)?.[1]}`)
    setAiCompleter(ai)
    const g = await createGift(false)
    // Layer 0 has no sender hint -> all AI
    const h1 = await call('POST', `/api/gifts/recipient/${g.recipient}/hint`)
    const h2 = await call('POST', `/api/gifts/recipient/${g.recipient}/hint`)
    const h3 = await call('POST', `/api/gifts/recipient/${g.recipient}/hint`)
    const h4 = await call('POST', `/api/gifts/recipient/${g.recipient}/hint`)
    expect([h1.json.level, h2.json.level, h3.json.level]).toEqual([1, 2, 3])
    expect(h3.json.hints).toHaveLength(3)
    expect(h3.json.hintsLeft).toBe(0)
    expect(h4.json.done).toBe(true)
    expect(ai).toHaveBeenCalledTimes(3)
    expect(ai.mock.calls[0][1]).toEqual({ maxTokens: CAPS.hintMaxTokens })
    const view = await call('GET', `/api/gifts/recipient/${g.recipient}`)
    expect(view.json.hints).toHaveLength(3)
    // Cached per gift+layer+level
    expect([...stores.get('hints')!.keys()].sort()).toEqual([`hint-${view.json.id}-0-1`, `hint-${view.json.id}-0-2`, `hint-${view.json.id}-0-3`])
    // Next layer: sender wrote a hint -> level 1 is free
    await call('POST', `/api/gifts/recipient/${g.recipient}/guess`, { answer: 'taco truck' })
    const n1 = await call('POST', `/api/gifts/recipient/${g.recipient}/hint`)
    expect(n1.json.hints).toEqual(['Sounds like a snack'])
    expect(ai).toHaveBeenCalledTimes(3)
  })
  it('re-uses cached hints instead of re-billing (e.g. after a sender reset)', async () => {
    const ai = vi.fn(async () => 'Think of wheels and salsa.')
    setAiCompleter(ai)
    const g = await createGift(false)
    await call('POST', `/api/gifts/recipient/${g.recipient}/hint`)
    // wipe revealed state but keep cache
    const gifts = stores.get('gifts')!
    const [key, entry] = [...gifts.entries()][0]
    const gift = JSON.parse(entry.data as string)
    gift.revealedHints = {}
    gifts.set(key, { data: JSON.stringify(gift) })
    const again = await call('POST', `/api/gifts/recipient/${g.recipient}/hint`)
    expect(again.json.hints).toEqual(['Think of wheels and salsa.'])
    expect(ai).toHaveBeenCalledTimes(1)
  })
  it('demo gift hints are static and never call AI', async () => {
    const ai = vi.fn(async () => 'x')
    setAiCompleter(ai)
    await call('POST', '/api/demo/seed')
    const a = await call('POST', '/api/gifts/recipient/demo-unwrap/hint')
    const b = await call('POST', '/api/gifts/recipient/demo-unwrap/hint')
    const c = await call('POST', '/api/gifts/recipient/demo-unwrap/hint')
    expect(c.json.hints).toEqual(DEMO_HINTS[0])
    expect(a.json.level).toBe(1)
    expect(b.json.level).toBe(2)
    expect(ai).not.toHaveBeenCalled()
  })
  it('every demo hint is leak-free', () => {
    const demo = buildDemoGift()
    DEMO_HINTS.forEach((hints, i) => hints.forEach((h) => expect(hintLeaksAnswer(h, demo.layers[i].normalizedAnswers)).toBe(false)))
  })
})

describe('no answer / gift leakage', () => {
  it('replaces an AI hint that contains the answer with a safe fallback', async () => {
    setAiCompleter(async () => 'The answer is Taco Truck, obviously!')
    const g = await createGift(false)
    const h = await call('POST', `/api/gifts/recipient/${g.recipient}/hint`)
    expect(h.status).toBe(200)
    assertNoSecret(h.text)
    expect(h.json.hints[0]).toMatch(/think back/i)
  })
  it('sanitizeHint catches spaced / cased answers', () => {
    expect(sanitizeHint('it is B-I-S-C-U-I-T', ['biscuit'], 2)).not.toMatch(/biscuit/i)
    expect(sanitizeHint('A crunchy snack name', ['biscuit'], 1)).toBe('A crunchy snack name')
  })
  it('hint responses never include answers, the gift or tokens', async () => {
    setAiCompleter(async () => 'Think about wheels and salsa.')
    const g = await createGift(true)
    for (let i = 0; i < 4; i++) {
      const h = await call('POST', `/api/gifts/recipient/${g.recipient}/hint`)
      assertNoSecret(h.text, [g.sender, g.imageKey!])
    }
    const v = await call('GET', `/api/gifts/recipient/${g.recipient}`)
    assertNoSecret(v.text, [g.sender, g.imageKey!])
  })
  it('hint prompts never include the gift contents', async () => {
    const ai = vi.fn(async (_m: unknown, _o: unknown) => 'Think about wheels.')
    setAiCompleter(ai)
    const g = await createGift(true)
    await call('POST', `/api/gifts/recipient/${g.recipient}/hint`)
    const prompt = JSON.stringify(ai.mock.calls[0][0])
    for (const s of [SECRET_MESSAGE, SECRET_CODE, SECRET_LINK]) expect(prompt).not.toContain(s)
  })
  it('hints are only for the current layer and stop once opened', async () => {
    setAiCompleter(async () => 'Something warm.')
    const g = await createGift(false)
    await unwrapAll(g.recipient)
    const h = await call('POST', `/api/gifts/recipient/${g.recipient}/hint`)
    expect(h.status).toBe(400)
  })
  it('reaction endpoint responses never echo the gift or answers', async () => {
    const g = await createGift(false)
    const fd = new FormData()
    fd.append('kind', 'text')
    fd.append('text', 'I cried!')
    const early = await call('POST', `/api/gifts/recipient/${g.recipient}/reaction`, fd)
    assertNoSecret(early.text, [g.sender])
    await unwrapAll(g.recipient)
    const fd2 = new FormData()
    fd2.append('kind', 'text')
    fd2.append('text', 'I cried!')
    const ok = await call('POST', `/api/gifts/recipient/${g.recipient}/reaction`, fd2)
    expect(ok.status).toBe(200)
    assertNoSecret(ok.text, [g.sender])
  })
  it('bad tokens 404 on every new endpoint', async () => {
    for (const [m, p] of [
      ['POST', '/api/gifts/recipient/nope/hint'],
      ['GET', '/api/gifts/recipient/nope/photo'],
      ['GET', '/api/gifts/sender/nope/photo'],
      ['GET', '/api/gifts/sender/nope/reaction/media'],
    ]) {
      const r = await call(m, p)
      expect(r.status).toBe(404)
    }
    const fd = new FormData()
    fd.append('kind', 'text')
    fd.append('text', 'hi')
    expect((await call('POST', '/api/gifts/recipient/nope/reaction', fd)).status).toBe(404)
  })
})

describe('reaction upload gating', () => {
  it('validateReaction rejects before unwrap and enforces size/type', () => {
    expect(validateReaction({ opened: false }, { kind: 'text', text: 'hi' })).toMatchObject({ ok: false, status: 403 })
    expect(validateReaction({ opened: true }, { kind: 'video', contentType: 'video/webm;codecs=vp8,opus', size: 1000 })).toMatchObject({ ok: true, contentType: 'video/webm' })
    expect(validateReaction({ opened: true }, { kind: 'video', contentType: 'video/mp4', size: 9 * 1024 * 1024 })).toMatchObject({ ok: false, status: 413 })
    expect(validateReaction({ opened: true }, { kind: 'video', contentType: 'image/png', size: 10 })).toMatchObject({ ok: false, status: 415 })
    expect(validateReaction({ opened: true }, { kind: 'audio', contentType: 'video/webm', size: 10 })).toMatchObject({ ok: false, status: 415 })
    expect(validateReaction({ opened: true }, { kind: 'audio', contentType: 'audio/mp4', size: 10 })).toMatchObject({ ok: true })
    expect(validateReaction({ opened: true }, { kind: 'text', text: 'x'.repeat(1001) })).toMatchObject({ ok: false, status: 413 })
    expect(validateReaction({ opened: true }, { kind: 'gif', size: 1 })).toMatchObject({ ok: false, status: 400 })
    expect(baseMime('Video/MP4; codecs=avc1')).toBe('video/mp4')
  })
  it('rejects uploads before the gift is fully unwrapped', async () => {
    const g = await createGift(false)
    const fd = new FormData()
    fd.append('kind', 'video')
    fd.append('file', new File([new Uint8Array(100)], 'r.webm', { type: 'video/webm' }))
    const r = await call('POST', `/api/gifts/recipient/${g.recipient}/reaction`, fd)
    expect(r.status).toBe(403)
    await call('POST', `/api/gifts/recipient/${g.recipient}/guess`, { answer: 'taco truck' })
    const fd2 = new FormData()
    fd2.append('kind', 'text')
    fd2.append('text', 'too early')
    expect((await call('POST', `/api/gifts/recipient/${g.recipient}/reaction`, fd2)).status).toBe(403)
    expect(stores.get('reactions')?.size ?? 0).toBe(0)
  })
  it('enforces type and size limits over HTTP', async () => {
    const g = await createGift(false)
    await unwrapAll(g.recipient)
    const bad = new FormData()
    bad.append('kind', 'video')
    bad.append('file', new File([new Uint8Array(100)], 'r.exe', { type: 'application/octet-stream' }))
    expect((await call('POST', `/api/gifts/recipient/${g.recipient}/reaction`, bad)).status).toBe(415)
    const big = new FormData()
    big.append('kind', 'video')
    big.append('file', new File([new Uint8Array(6 * 1024 * 1024)], 'r.webm', { type: 'video/webm' }))
    expect((await call('POST', `/api/gifts/recipient/${g.recipient}/reaction`, big)).status).toBe(413)
  })
  it('stores a video reaction visible only through the sender dashboard, with range support', async () => {
    const g = await createGift(false)
    await unwrapAll(g.recipient)
    const fd = new FormData()
    fd.append('kind', 'video')
    fd.append('file', new File([new Uint8Array(2000).fill(7)], 'r.mp4', { type: 'video/mp4' }))
    const up = await call('POST', `/api/gifts/recipient/${g.recipient}/reaction`, fd)
    expect(up.status).toBe(200)
    const recip = await call('GET', `/api/gifts/recipient/${g.recipient}`)
    expect(recip.json.reactionSent).toBe(true)
    expect(recip.text).not.toContain('mediaUrl')
    expect(recip.text).not.toContain('/reaction/media')
    const sender = await call('GET', `/api/gifts/sender/${g.sender}`)
    expect(sender.json.reaction.kind).toBe('video')
    expect(sender.json.reaction.mediaUrl).toContain(`/api/gifts/sender/${g.sender}/reaction/media`)
    const media = await app.request(`http://localhost${sender.json.reaction.mediaUrl}`)
    expect(media.status).toBe(200)
    expect(media.headers.get('content-type')).toBe('video/mp4')
    expect((await media.arrayBuffer()).byteLength).toBe(2000)
    const ranged = await app.request(`http://localhost${sender.json.reaction.mediaUrl}`, { headers: { range: 'bytes=0-99' } })
    expect(ranged.status).toBe(206)
    expect(ranged.headers.get('content-range')).toBe('bytes 0-99/2000')
    // Replacing with a text note works and drops the old media.
    const fd2 = new FormData()
    fd2.append('kind', 'text')
    fd2.append('text', 'Thank you!!')
    expect((await call('POST', `/api/gifts/recipient/${g.recipient}/reaction`, fd2)).status).toBe(200)
    const s2 = await call('GET', `/api/gifts/sender/${g.sender}`)
    expect(s2.json.reaction).toMatchObject({ kind: 'text', text: 'Thank you!!' })
    expect(stores.get('reactions')!.size).toBe(0)
  })
  it('demo reactions are wiped on reseed', async () => {
    await call('POST', '/api/demo/seed')
    for (const a of ['christmas', 'stocking', 'rudolph']) await call('POST', '/api/gifts/recipient/demo-unwrap/guess', { answer: a })
    const fd = new FormData()
    fd.append('kind', 'audio')
    fd.append('file', new File([new Uint8Array(50)], 'r.webm', { type: 'audio/webm' }))
    expect((await call('POST', '/api/gifts/recipient/demo-unwrap/reaction', fd)).status).toBe(200)
    expect(stores.get('reactions')!.size).toBe(1)
    await call('POST', '/api/demo/seed')
    expect(stores.get('reactions')!.size).toBe(0)
    expect((await call('GET', '/api/gifts/recipient/demo-unwrap')).json.reactionSent).toBe(false)
  })
})

describe('photo gating', () => {
  it('validatePhoto checks size, declared type and magic bytes', () => {
    expect(validatePhoto('image/png', 100, PNG)).toEqual({ ok: true, contentType: 'image/png' })
    expect(validatePhoto('image/png', 6 * 1024 * 1024, PNG)).toMatchObject({ ok: false, status: 413 })
    expect(validatePhoto('image/svg+xml', 100, PNG)).toMatchObject({ ok: false, status: 415 })
    expect(validatePhoto('image/png', 100, new TextEncoder().encode('<html>hello</html>'))).toMatchObject({ ok: false, status: 415 })
  })
  it('canServePhoto only lets the recipient see it after the full unwrap', () => {
    expect(canServePhoto({ opened: false, payload: { imageKey: 'k' } }, 'recipient')).toBe(false)
    expect(canServePhoto({ opened: true, payload: { imageKey: 'k' } }, 'recipient')).toBe(true)
    expect(canServePhoto({ opened: false, payload: { imageKey: 'k' } }, 'sender')).toBe(true)
    expect(canServePhoto({ opened: true, payload: {} }, 'recipient')).toBe(false)
  })
  it('upload rejects non-images and oversize files', async () => {
    const fake = new FormData()
    fake.append('image', new File([new TextEncoder().encode('not really a png at all')], 'x.png', { type: 'image/png' }))
    expect((await call('POST', '/api/images', fake)).status).toBe(415)
    const big = new FormData()
    const bytes = new Uint8Array(5 * 1024 * 1024 + 10)
    bytes.set(PNG)
    big.append('image', new File([bytes], 'x.png', { type: 'image/png' }))
    expect((await call('POST', '/api/images', big)).status).toBe(413)
  })
  it('photo is 403 to the recipient until every layer is unwrapped, then served', async () => {
    const g = await createGift(true)
    const before = await call('GET', `/api/gifts/recipient/${g.recipient}/photo`)
    expect(before.status).toBe(403)
    const view = await call('GET', `/api/gifts/recipient/${g.recipient}`)
    expect(view.json.payload).toBeNull()
    expect(view.text).not.toContain('photo')
    await call('POST', `/api/gifts/recipient/${g.recipient}/guess`, { answer: 'taco truck' })
    expect((await call('GET', `/api/gifts/recipient/${g.recipient}/photo`)).status).toBe(403)
    const done = await unwrapAll(g.recipient).catch(async () => call('POST', `/api/gifts/recipient/${g.recipient}/guess`, { answer: 'biscuit' }))
    void done
    const after = await app.request(`http://localhost/api/gifts/recipient/${g.recipient}/photo`)
    expect(after.status).toBe(200)
    expect(after.headers.get('content-type')).toBe('image/png')
    expect(new Uint8Array(await after.arrayBuffer())).toEqual(PNG)
  })
  it('the reveal payload has message, photo, link label and code but never the raw blob key', async () => {
    const g = await createGift(true)
    const r = await unwrapAll(g.recipient)
    expect(r.json.payload).toMatchObject({
      message: SECRET_MESSAGE,
      giftCode: SECRET_CODE,
      giftLink: SECRET_LINK,
      giftLinkLabel: 'A coffee on me ☕',
      photoUrl: `/api/gifts/recipient/${g.recipient}/photo`,
    })
    expect(r.text).not.toContain(g.imageKey!)
    const v = await call('GET', `/api/gifts/recipient/${g.recipient}`)
    expect(v.text).not.toContain(g.imageKey!)
  })
  it('the old public image URL is gone', async () => {
    const key = await uploadPhoto()
    expect((await call('GET', `/api/images/${key}`)).status).toBe(404)
  })
  it('sender always sees their own photo', async () => {
    const g = await createGift(true)
    const s = await call('GET', `/api/gifts/sender/${g.sender}`)
    expect(s.json.payload.photoUrl).toBe(`/api/gifts/sender/${g.sender}/photo`)
    expect((await app.request(`http://localhost${s.json.payload.photoUrl}`)).status).toBe(200)
  })
})

describe('riddle parsing and misc', () => {
  it('parses and cleans model output', () => {
    expect(parseRiddles('nonsense')).toEqual([])
    expect(parseRiddles('```json\n{"riddles":[{"question":"Q?","answers":"A","hint":"h"},{"question":""}]}\n```')).toEqual([
      { question: 'Q?', answers: ['A'], hint: 'h' },
    ])
  })
  it('every Blobs store uses strong consistency', async () => {
    consistencies.length = 0
    setAiCompleter(async () => 'Wheels and salsa.')
    const g = await createGift(true)
    await call('POST', `/api/gifts/recipient/${g.recipient}/hint`)
    await call('POST', '/api/ai/riddles', { memories: ['x'] })
    await call('POST', '/api/demo/seed')
    expect(consistencies.length).toBeGreaterThan(0)
    expect(new Set(consistencies)).toEqual(new Set(['strong']))
  })
  it('recipient view exposes hintsLeft and reactionSent only', () => {
    const v = toRecipientView({ ...buildDemoGift() })
    expect(v.hintsLeft).toBe(3)
    expect(v.reactionSent).toBe(false)
  })
})

describe('local AI mock mode', () => {
  it('is only enabled by AI_MOCK=1 together with netlify dev', async () => {
    const { isMockAiEnabled } = await import('../../netlify/server/lib/mock-ai')
    expect(isMockAiEnabled({})).toBe(false)
    expect(isMockAiEnabled({ AI_MOCK: '1' })).toBe(false)
    expect(isMockAiEnabled({ NETLIFY_LOCAL: 'true' })).toBe(false)
    expect(isMockAiEnabled({ AI_MOCK: 'true', NETLIFY_LOCAL: 'true' })).toBe(false)
    expect(isMockAiEnabled({ AI_MOCK: '1', NETLIFY_LOCAL: 'true' })).toBe(true)
  })
  it('mock hints never leak answers', async () => {
    const { mockComplete } = await import('../../netlify/server/lib/mock-ai')
    vi.useFakeTimers()
    const raw = mockComplete([{ role: 'user', content: '1. We met at a rooftop cafe in the rain\n2. one more samosa joke\n3. road trip song' }], { json: true })
    await vi.advanceTimersByTimeAsync(2000)
    const riddles = parseRiddles(await raw)
    expect(riddles).toHaveLength(3)
    for (const r of riddles) {
      for (let level = 1; level <= 3; level++) {
        const p = mockComplete([{ role: 'user', content: `Riddle: ${r.question}\nlevel ${level} of 3` }], {})
        await vi.advanceTimersByTimeAsync(2000)
        const h = await p
        expect(hintLeaksAnswer(h, r.answers.map((a) => a.toLowerCase().replace(/[^a-z0-9]/g, '')))).toBe(false)
      }
    }
    vi.useRealTimers()
  })
})
