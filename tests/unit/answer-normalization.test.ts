import { describe, it, expect } from 'vitest'
import { normalizeAnswer, checkAnswer } from '../../netlify/server/index'

describe('normalizeAnswer', () => {
  it('converts to lowercase', () => {
    expect(normalizeAnswer('CHRISTMAS')).toBe('christmas')
    expect(normalizeAnswer('ChRiStMaS')).toBe('christmas')
  })

  it('removes accents', () => {
    expect(normalizeAnswer('café')).toBe('cafe')
    expect(normalizeAnswer('naïve')).toBe('naive')
    expect(normalizeAnswer('résumé')).toBe('resume')
    expect(normalizeAnswer('Zürich')).toBe('zurich')
  })

  it('removes whitespace', () => {
    expect(normalizeAnswer('  hello  ')).toBe('hello')
    expect(normalizeAnswer('hello world')).toBe('helloworld')
    expect(normalizeAnswer('  hello   world  ')).toBe('helloworld')
  })

  it('removes special characters', () => {
    expect(normalizeAnswer("it's"!)).toBe('its')
    expect(normalizeAnswer('hello-world')).toBe('helloworld')
    expect(normalizeAnswer('hello_world')).toBe('helloworld')
    expect(normalizeAnswer('hello@world.com')).toBe('helloworldcom')
  })

  it('keeps only alphanumeric', () => {
    expect(normalizeAnswer('abc123')).toBe('abc123')
    expect(normalizeAnswer('abc!@#123')).toBe('abc123')
  })

  it('handles empty strings', () => {
    expect(normalizeAnswer('')).toBe('')
    expect(normalizeAnswer('   ')).toBe('')
    expect(normalizeAnswer('!!!')).toBe('')
  })

  it('handles unicode', () => {
    expect(normalizeAnswer('piñata')).toBe('pinata')
    expect(normalizeAnswer('Ñoño')).toBe('nono')
  })
})

describe('checkAnswer', () => {
  it('matches exact normalized answer', () => {
    expect(checkAnswer('christmas', ['christmas'])).toBe(true)
    expect(checkAnswer('CHRISTMAS', ['christmas'])).toBe(true)
    expect(checkAnswer('Christmas', ['christmas'])).toBe(true)
  })

  it('matches any of multiple accepted answers', () => {
    expect(checkAnswer('christmas', ['christmas', 'xmas'])).toBe(true)
    expect(checkAnswer('xmas', ['christmas', 'xmas'])).toBe(true)
    expect(checkAnswer('XMAS', ['christmas', 'xmas'])).toBe(true)
  })

  it('handles whitespace in input', () => {
    expect(checkAnswer('  christmas  ', ['christmas'])).toBe(true)
    expect(checkAnswer('christ mas', ['christmas'])).toBe(true)
  })

  it('handles accents in input', () => {
    expect(checkAnswer('résumé', ['resume'])).toBe(true)
    expect(checkAnswer('cafe', ['cafe'])).toBe(true)
    expect(checkAnswer('café', ['cafe'])).toBe(true)
  })

  it('rejects wrong answers', () => {
    expect(checkAnswer('easter', ['christmas'])).toBe(false)
    expect(checkAnswer('hallowen', ['christmas', 'xmas'])).toBe(false)
  })

  it('rejects empty answers', () => {
    expect(checkAnswer('', ['christmas'])).toBe(false)
    expect(checkAnswer('   ', ['christmas'])).toBe(false)
    expect(checkAnswer('!!!', ['christmas'])).toBe(false)
  })

  it('handles numbers', () => {
    expect(checkAnswer('2024', ['2024'])).toBe(true)
    expect(checkAnswer('twenty24', ['twenty24'])).toBe(true)
  })
})
