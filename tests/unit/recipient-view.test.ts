import { describe, it, expect } from 'vitest'
import { toGuessResponse, toRecipientView, type RecipientView } from '../../netlify/server/index'

const secretAnswer = 'fluffythedog'
const hiddenMessage = 'Meet me under the oak tree at dusk'
const futureAnswer = 'secondlayersecret'

function sampleGift(overrides: Record<string, unknown> = {}) {
  return {
    id: 'gift1',
    senderToken: 'sender-secret',
    recipientToken: 'recipient-secret',
    senderName: 'Ada',
    recipientName: 'Grace',
    themeId: 'classic-holiday',
    layers: [
      {
        question: 'What was our dog called?',
        hints: ['Golden fur'],
        normalizedAnswers: [secretAnswer],
      },
      {
        question: 'Where did we meet?',
        hints: ['A city'],
        normalizedAnswers: [futureAnswer],
      },
    ],
    payload: {
      message: hiddenMessage,
      giftCode: 'CODE-999',
      giftLink: 'https://example.com/secret',
    },
    currentLayer: 0,
    opened: false,
    createdAt: '2026-12-06T00:00:00.000Z',
    guessCount: 0,
    ...overrides,
  }
}

function assertNoSecrets(view: RecipientView | Record<string, unknown>, extraForbidden: string[] = []) {
  const serialized = JSON.stringify(view)
  for (const secret of [secretAnswer, futureAnswer, 'sender-secret', ...extraForbidden]) {
    expect(serialized).not.toContain(secret)
  }
  expect(serialized).not.toContain('normalizedAnswers')
}

describe('toRecipientView', () => {
  it('hides answers and payload before the gift is earned', () => {
    const view = toRecipientView(sampleGift() as never)
    expect(view.question).toBe('What was our dog called?')
    expect(view.payload).toBeNull()
    expect(view.opened).toBe(false)
    assertNoSecrets(view, [hiddenMessage, 'CODE-999', 'https://example.com/secret'])
  })

  it('reveals only the payload after every layer is opened', () => {
    const view = toRecipientView(
      sampleGift({ opened: true, currentLayer: 2 }) as never
    )
    expect(view.question).toBeNull()
    expect(view.payload?.message).toBe(hiddenMessage)
    assertNoSecrets(view)
  })

  it('does not include a future layer question before it is reached', () => {
    const view = toRecipientView(sampleGift() as never)
    expect(view.question).not.toBe('Where did we meet?')
  })
})

describe('toGuessResponse', () => {
  it('returns only incorrect on a wrong guess', () => {
    const response = toGuessResponse(sampleGift() as never, false)
    expect(response).toEqual({ correct: false })
    assertNoSecrets(response, [hiddenMessage])
  })

  it('returns the next question without answers or payload', () => {
    const gift = sampleGift({ currentLayer: 1 })
    const response = toGuessResponse(gift as never, true)
    expect(response).toMatchObject({
      correct: true,
      opened: false,
      question: 'Where did we meet?',
      currentLayer: 1,
    })
    expect(JSON.stringify(response)).not.toContain(futureAnswer)
    expect(JSON.stringify(response)).not.toContain(hiddenMessage)
    expect(JSON.stringify(response)).not.toContain('payload')
  })

  it('returns the payload only when the final layer is solved', () => {
    const gift = sampleGift({ opened: true, currentLayer: 2 })
    const response = toGuessResponse(gift as never, true)
    expect(response).toMatchObject({
      correct: true,
      opened: true,
      payload: { message: hiddenMessage },
    })
    assertNoSecrets(response)
  })
})
