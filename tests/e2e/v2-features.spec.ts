import { test, expect } from '@playwright/test'
import path from 'node:path'

const OUT = '/workspace/puzzle-wrapped-export/v2'
const PHOTO = path.join(OUT, 'media', 'warm-memory.jpg')

test.use({
  launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-video-capture=${path.join(OUT, 'media', 'reaction.y4m')}`] },
  permissions: ['camera', 'microphone'],
})

test.describe('v2: AI riddles, hints, photo + gift link, reactions', () => {
  test('full story: AI-drafted riddles -> hints -> reveal -> reactions on dashboard', async ({ page }, testInfo) => {
    const mobile = testInfo.project.name === 'mobile'
    const shot = (name: string) => page.screenshot({ path: path.join(OUT, `${mobile ? 'mobile-' : ''}${name}.png`), fullPage: false })

    // AI is mocked in e2e (no credits): either the server AI_MOCK mode or a route stub.
    await page.route('**/api/ai/riddles', async (route) => {
      await new Promise((r) => setTimeout(r, 600))
      await route.fulfill({
        json: {
          remaining: 2,
          riddles: [
            { question: 'Rain, one umbrella too few. Where did our story begin?', answers: ['rooftop cafe'], hint: 'Look up, higher than the street.' },
            { question: 'What do we always say after "just a small bite"?', answers: ['one more samosa'], hint: '' },
          ],
        },
      })
    })

    await page.goto('/create')
    await page.fill('#senderName', 'Sohaib')
    await page.fill('#recipientName', 'Ayesha')
    await page.click('button:has-text("Neon Arcade")')
    await page.click('text=Next: Add Puzzles')

    await page.fill('#memory-0', 'We met at a rooftop cafe in the rain')
    await page.fill('#memory-1', 'Our inside joke: one more samosa')
    await page.click('button:has-text("Write riddles with AI")')
    await expect(page.getByTestId('ai-note')).toContainText('2 riddles drafted')
    await expect(page.locator('#question-0')).toHaveValue(/Rain, one umbrella/)
    await expect(page.locator('#answers-1')).toHaveValue('one more samosa')
    // Sender tweaks a drafted riddle; manual editing still works.
    await page.fill('#question-1', 'Whenever one of us says "just a small bite", what is the reply?')
    await page.getByTestId('ai-writer').scrollIntoViewIfNeeded()
    await shot('01-ai-riddle-writer')

    await page.click('text=Next: Add Payload')
    await page.fill('#message', 'Every rainy day still reminds me of you. Merry Christmas! ♥')
    await page.fill('#giftLinkLabel', 'A coffee on me ☕')
    await page.fill('#giftCode', 'SAMPLE-COFFEE-2026')
    await page.fill('#giftLink', 'https://example.com/coffee-gift')
    await page.setInputFiles('#imageUpload', PHOTO)
    await page.click('text=Create Gift')
    await expect(page).toHaveURL('/success')
    const recipientLink = await page.locator('input[aria-label="Recipient link"]').inputValue()
    const senderLink = await page.locator('input[aria-label="Sender dashboard link"]').inputValue()
    const token = recipientLink.split('/unwrap/')[1]
    const senderPath = new URL(senderLink).pathname

    // Server-side gating before unwrap
    const pre = await page.request.get(`/api/gifts/recipient/${token}`)
    const preBody = await pre.json()
    expect(preBody.payload).toBeNull()
    expect(JSON.stringify(preBody)).not.toContain('rooftop')
    expect((await page.request.get(`/api/gifts/recipient/${token}/photo`)).status()).toBe(403)

    await page.goto(new URL(recipientLink).pathname)
    await expect(page.locator('text=Rain, one umbrella')).toBeVisible()
    // Layer 1: sender-supplied hint is level 1
    await page.getByTestId('hint-button').click()
    await expect(page.getByTestId('hint-tag').first()).toContainText('Look up')
    // Level 2 comes from the server (AI or resting fallback); either way UI stays friendly
    await page.getByTestId('hint-button').click()
    await expect(page.getByTestId('hint-area')).toContainText(/Hint 2|resting/)
    await page.getByTestId('hint-area').scrollIntoViewIfNeeded()
    await page.waitForTimeout(900)
    await shot('02-hint-ui')

    await page.fill('#answer-input', 'Rooftop Café')
    await page.click('text=Unwrap Layer')
    await expect(page.locator('text=just a small bite')).toBeVisible()
    await page.fill('#answer-input', 'one more samosa!')
    await page.click('text=Unwrap Layer')

    await expect(page.getByTestId('gift-reveal')).toBeVisible()
    await expect(page.getByTestId('gift-ticket')).toContainText('A coffee on me ☕')
    await expect(page.getByTestId('gift-ticket')).toContainText('SAMPLE-COFFEE-2026')
    await expect(page.locator('.polaroid img')).toBeVisible()
    expect(await page.locator('.polaroid img').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)

    // Text reaction first
    await page.getByTestId('open-reaction').click()
    await expect(page.getByTestId('reaction-recorder')).toBeVisible()
    await page.click('button:has-text("Note")')
    await page.fill('#reaction-text', 'I cried at the café riddle. Thank you!')
    await page.getByTestId('reaction-send').click()
    await expect(page.getByTestId('reaction-sent')).toBeVisible()

    const dash = await page.context().newPage()
    await dash.goto(senderPath)
    await expect(dash.getByTestId('sender-reaction-text')).toContainText('I cried at the café riddle')

    // Then replace it with a video reaction from the fake camera
    await page.click('text=Record a new one instead')
    await page.click('button:has-text("Video")')
    await page.waitForTimeout(800)
    await page.getByTestId('rec-start').click()
    await expect(page.getByTestId('rec-stop')).toBeVisible({ timeout: 8000 })
    await page.waitForTimeout(2200)
    await page.getByTestId('reaction-recorder').scrollIntoViewIfNeeded()
    await shot('03-reaction-recorder')
    await page.getByTestId('rec-stop').click()
    await expect(page.getByTestId('reaction-preview')).toBeVisible()
    await page.getByTestId('reaction-send').click()
    await expect(page.getByTestId('reaction-sent')).toBeVisible({ timeout: 15000 })

    await dash.reload()
    const vid = dash.getByTestId('sender-reaction-video')
    await expect(vid).toBeVisible()
    const src = await vid.getAttribute('src')
    const media = await dash.request.get(src!)
    expect(media.status()).toBe(200)
    expect(media.headers()['content-type']).toMatch(/video\/(webm|mp4)/)
    await dash.getByTestId('sender-reaction').scrollIntoViewIfNeeded()
    await dash.waitForTimeout(800)
    await dash.screenshot({ path: path.join(OUT, `${mobile ? 'mobile-' : ''}04-sender-dashboard-reaction.png`) })

    // Reaction is not reachable via the recipient link
    const after = await page.request.get(`/api/gifts/recipient/${token}`)
    const afterText = await after.text()
    expect(afterText).not.toContain('/reaction/media')
    expect(afterText).not.toContain('I cried')
  })

  test('demo gift serves 3 static hints then stops', async ({ page }) => {
    await page.goto('/unwrap/demo-unwrap')
    await expect(page.locator('text=December 25th')).toBeVisible()
    for (let i = 0; i < 3; i++) {
      await page.getByTestId('hint-button').click()
      await expect(page.getByTestId('hint-tag')).toHaveCount(i + 1)
    }
    await expect(page.getByTestId('hint-tag').nth(2)).toContainText('starts with C')
    await expect(page.getByTestId('hint-button')).toHaveCount(0)
  })

  test('reaction upload is refused before the gift is unwrapped', async ({ request }) => {
    await request.post('/api/demo/seed')
    const res = await request.post('/api/gifts/recipient/demo-unwrap/reaction', {
      multipart: { kind: 'text', text: 'sneaky' },
    })
    expect(res.status()).toBe(403)
  })
})
