import { test, expect } from '@playwright/test'

test.describe('Gift Creation and Unwrapping Flow', () => {
  test('should create a gift and unwrap it layer by layer', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('h1')).toContainText('Puzzle Wrapped', { timeout: 15000 })

    await page.click('text=Create a Gift')
    await expect(page).toHaveURL('/create')

    await page.fill('#senderName', 'Test Sender')
    await page.fill('#recipientName', 'Test Recipient')

    await page.click('button:has-text("Classic Holiday")')

    await page.click('text=Next: Add Puzzles')

    await page.fill('#question-0', 'What color is the sky?')
    await page.fill('#answers-0', 'blue')
    await page.fill('#hint-0', 'Look up!')

    await page.click('text=+ Add Another Layer')
    await page.fill('#question-1', 'What is 2+2?')
    await page.fill('#answers-1', '4\nfour')

    await page.click('text=Next: Add Payload')

    await page.fill('#message', 'Congratulations! You solved the puzzle!')
    await page.fill('#giftCode', 'TEST-CODE-123')

    await page.click('text=Create Gift')

    await expect(page).toHaveURL('/success')
    await expect(page.locator('h1')).toContainText('Your Gift is Ready')

    const recipientLink = await page.locator('input[aria-label="Recipient link"]').inputValue()
    expect(recipientLink).toContain('/unwrap/')

    const token = recipientLink.split('/unwrap/')[1]
    const preview = await page.request.get(`/api/gifts/recipient/${token}`)
    const previewBody = await preview.json()
    expect(previewBody.payload).toBeNull()
    expect(JSON.stringify(previewBody)).not.toContain('blue')
    expect(JSON.stringify(previewBody)).not.toContain('normalizedAnswers')

    const recipientPath = new URL(recipientLink).pathname
    await page.goto(recipientPath)

    await expect(page.locator('h1')).toContainText('Test Recipient')
    await expect(page.locator('text=from Test Sender')).toBeVisible()

    await expect(page.locator('text=What color is the sky?')).toBeVisible()
    await expect(page.locator('text=Layer 1 of 2')).toBeVisible()

    await page.fill('#answer-input', 'red')
    await page.click('text=Unwrap Layer')
    await expect(page.locator('text=not quite right')).toBeVisible()

    await page.fill('#answer-input', 'blue')
    await page.click('text=Unwrap Layer')

    await expect(page.locator('text=What is 2+2?')).toBeVisible({ timeout: 10000 })
    await expect(page.locator('text=Layer 2 of 2')).toBeVisible()

    await page.fill('#answer-input', 'four')
    await page.click('text=Unwrap Layer')

    await expect(page.locator('text=You unwrapped it!')).toBeVisible({ timeout: 10000 })
    await expect(page.locator('text=Congratulations! You solved the puzzle!')).toBeVisible()
    await expect(page.locator('text=TEST-CODE-123')).toBeVisible()
  })

  test('should show sender progress dashboard', async ({ page }) => {
    await page.goto('/')
    await page.click('text=Create a Gift')

    await page.fill('#senderName', 'Dashboard Tester')
    await page.fill('#recipientName', 'Dashboard Recipient')
    await page.click('text=Next: Add Puzzles')

    await page.fill('#question-0', 'Simple question?')
    await page.fill('#answers-0', 'answer')
    await page.click('text=Next: Add Payload')

    await page.fill('#message', 'Test message')
    await page.click('text=Create Gift')

    await expect(page).toHaveURL('/success')

    await page.click('text=View Dashboard')

    await expect(page.locator('h1')).toContainText('Gift for Dashboard Recipient')
    await expect(page.locator('text=from Dashboard Tester')).toBeVisible()
    await expect(page.locator('text=Waiting to be opened')).toBeVisible()
    await expect(page.locator('text=0 / 1')).toBeVisible()

    await expect(page.locator('text=Simple question?')).toBeVisible()
    await expect(page.locator('p.whitespace-pre-wrap')).toContainText('Test message')
  })

  test('should handle invalid gift token', async ({ page }) => {
    await page.goto('/unwrap/invalid-token-12345')

    await expect(page.locator('text=Gift not found')).toBeVisible()
    await expect(page.locator('text=Go Home')).toBeVisible()
  })
})

test.describe('Theme Selection', () => {
  test('should allow selecting different themes', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'chromium', 'Capture each theme once')
    await page.goto('/create')
    await expect(page.locator('h1')).toContainText('Create a Puzzle Gift')

    const themes = [
      'Classic Holiday',
      'Midnight Aurora',
      'Candy Cane',
      'Nordic Minimal',
      'Neon Arcade',
      'Botanical Garden',
    ]

    for (const themeName of themes) {
      const themeButton = page.locator(`button[aria-label^="${themeName} theme"]`)
      await themeButton.click()
      await expect(themeButton).toHaveAttribute('aria-pressed', 'true')
      const slug = themeName.toLowerCase().replace(/\s+/g, '-')
      await page.screenshot({
        path: `artifacts/themes/${slug}.png`,
        fullPage: true,
      })
    }
  })
})

test.describe('Demo Gift', () => {
  test.beforeEach(async ({ request }) => {
    await request.post('http://localhost:8888/api/demo/seed')
  })

  test('should load and play demo gift', async ({ page }) => {
    await page.goto('/unwrap/demo-unwrap')

    await expect(page.locator('h1')).toContainText('Hackathon Judge')
    await expect(page.locator('text=from The Netlify Team')).toBeVisible()

    await expect(page.locator('text=What holiday do we celebrate on December 25th?')).toBeVisible()

    await page.fill('#answer-input', 'christmas')
    await page.click('text=Unwrap Layer')

    await expect(page.locator('text=What do you hang on a fireplace')).toBeVisible({ timeout: 10000 })

    await page.fill('#answer-input', 'stocking')
    await page.click('text=Unwrap Layer')

    await expect(page.locator("text=What's the name of Santa's red-nosed reindeer")).toBeVisible({ timeout: 10000 })

    await page.fill('#answer-input', 'rudolph')
    await page.click('text=Unwrap Layer')

    await expect(page.locator('text=You unwrapped it!')).toBeVisible({ timeout: 10000 })
    await expect(page.locator('text=Congratulations on unwrapping this demo gift')).toBeVisible()
  })
})

test.describe('Mobile Viewport', () => {
  test.use({ viewport: { width: 375, height: 667 } })

  test('should work on mobile viewport', async ({ page }) => {
    await page.goto('/')

    await expect(page.locator('h1')).toBeVisible()
    await expect(page.locator('text=Create a Gift')).toBeVisible()

    await page.click('text=Create a Gift')
    await expect(page).toHaveURL('/create')

    await expect(page.locator('#senderName')).toBeVisible()
    await expect(page.locator('#recipientName')).toBeVisible()

    await page.screenshot({ path: 'artifacts/themes/mobile-create.png', fullPage: true })
  })
})

test.describe('Accessibility', () => {
  test('should have proper focus management', async ({ page }) => {
    await page.goto('/create')

    await page.keyboard.press('Tab')
    
    const focused = page.locator(':focus')
    await expect(focused).toBeVisible()
  })

  test('should have ARIA labels', async ({ page }) => {
    await page.goto('/create')

    await expect(page.locator('[role="progressbar"]')).toBeVisible()
    await expect(page.locator('label[for="senderName"]')).toBeVisible()
    await expect(page.locator('label[for="recipientName"]')).toBeVisible()
  })
})
