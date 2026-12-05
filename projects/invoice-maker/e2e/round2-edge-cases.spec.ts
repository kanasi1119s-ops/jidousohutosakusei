import { test, expect } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => localStorage.clear())
  await page.reload()
})

test('登録番号の形式エラーが表示される', async ({ page }) => {
  await page.fill('#regNo', 'T123')
  await expect(page.locator('#errors')).toContainText('登録番号')
})

test('不正な単価・巨大な単価でクラッシュせずエラーになる', async ({ page }) => {
  await page.fill('.it-price', 'abc')
  await expect(page.locator('#errors')).toContainText('単価')
  await page.fill('.it-price', '99999999999')
  await expect(page.locator('#errors')).toContainText('単価')
  await expect(page.locator('h1')).toBeVisible()
})

test('XSS文字列はテキストとして表示される', async ({ page }) => {
  await page.fill('#clientName', '<img src=x onerror="window.__x=1">')
  await expect(page.locator('.client')).toContainText('<img src=x')
  expect(await page.evaluate(() => (window as unknown as { __x?: number }).__x)).toBeUndefined()
})

test('印刷時は入力フォームが非表示になりプレビューだけが残る', async ({ page }) => {
  await page.emulateMedia({ media: 'print' })
  await expect(page.locator('#form')).toBeHidden()
  await expect(page.locator('#preview')).toBeVisible()
})

test('PC幅・スマホ幅で横スクロールが発生しない', async ({ page }) => {
  for (const w of [375, 1280]) {
    await page.setViewportSize({ width: w, height: 800 })
    await page.fill('#clientName', 'とても長い名前のお客様株式会社'.repeat(3))
    const over = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)
    expect(over, `width=${w}`).toBe(false)
  }
})

test('オフラインでも動作する', async ({ page, context }) => {
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await page.reload()
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, { timeout: 15000 })
  await context.setOffline(true)
  await page.reload()
  await expect(page.locator('h1')).toHaveText('インボイス請求書メーカー')
  await page.fill('.it-price', '1000')
  await expect(page.locator('.doc-total')).toContainText('1,100円')
  await context.setOffline(false)
})

test('数量を空欄にしてもNaNが表示されない', async ({ page }) => {
  await page.fill('.it-price', '1000')
  await page.fill('.it-qty', '')
  await expect(page.locator('#preview')).not.toContainText('NaN')
  await expect(page.locator('#errors')).toContainText('数量')
})
