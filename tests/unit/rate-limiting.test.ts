import { describe, it, expect, beforeEach } from 'vitest'
import { checkRateLimit, resetRateLimits } from '../../netlify/server/index'

describe('checkRateLimit', () => {
  beforeEach(() => {
    resetRateLimits()
  })

  it('allows first guess', () => {
    const result = checkRateLimit('gift-1')
    expect(result.allowed).toBe(true)
    expect(result.retryAfter).toBeUndefined()
  })

  it('allows up to 10 guesses per minute', () => {
    for (let i = 0; i < 10; i++) {
      const result = checkRateLimit('gift-2')
      expect(result.allowed).toBe(true)
    }
  })

  it('blocks 11th guess within a minute', () => {
    for (let i = 0; i < 10; i++) {
      checkRateLimit('gift-3')
    }
    const result = checkRateLimit('gift-3')
    expect(result.allowed).toBe(false)
    expect(result.retryAfter).toBeGreaterThan(0)
    expect(result.retryAfter).toBeLessThanOrEqual(60)
  })

  it('tracks different gifts independently', () => {
    for (let i = 0; i < 10; i++) {
      checkRateLimit('gift-4')
    }

    const result1 = checkRateLimit('gift-4')
    expect(result1.allowed).toBe(false)

    const result2 = checkRateLimit('gift-5')
    expect(result2.allowed).toBe(true)
  })

  it('resets after a minute', async () => {
    const originalDateNow = Date.now
    let mockTime = Date.now()

    Date.now = () => mockTime

    for (let i = 0; i < 10; i++) {
      checkRateLimit('gift-6')
    }

    let result = checkRateLimit('gift-6')
    expect(result.allowed).toBe(false)

    mockTime += 61000

    result = checkRateLimit('gift-6')
    expect(result.allowed).toBe(true)

    Date.now = originalDateNow
  })
})
