import { test, expect } from '@playwright/test'

test('一度開けばネットワーク切断後も再読み込みして使える', async ({ page, context }) => {
  await page.goto('/')
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await page.reload() // SW制御下に入る
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await context.setOffline(true)
  await page.reload()
  await expect(page.locator('h1')).toHaveText('インボイス請求書メーカー')
  await page.fill('[aria-label="単価1"]', '500')
  await expect(page.locator('#preview .grand')).toContainText('¥550')
  await context.setOffline(false)
})

test('スマホ幅でも横スクロールが発生しない', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await page.goto('/')
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)
  expect(overflow).toBe(false)
})
