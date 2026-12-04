import { test, expect } from '@playwright/test'

test('巨大な入力値でもクラッシュしない', async ({ page }) => {
  await page.goto('/')
  await page.fill('#monthlyYen', '99999999')
  await page.fill('#years', '60')
  await page.fill('#annualRatePct', '50')
  await page.click('button[type="submit"]')
  await expect(page.locator('#errors')).toHaveText('')
  await expect(page.locator('#headline')).toContainText('60年後の評価額')
})

test('空欄送信でエラー表示', async ({ page }) => {
  await page.goto('/')
  await page.fill('#monthlyYen', '')
  await page.click('button[type="submit"]')
  await expect(page.locator('#errors')).toContainText('数値')
})

test('PC幅1280pxでも横スクロールなし', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto('/')
  const over = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)
  expect(over).toBe(false)
})

test('オフラインでもコア機能が動作する', async ({ page, context }) => {
  await page.goto('/')
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, { timeout: 10000 })
  await context.setOffline(true)
  await page.reload()
  await expect(page.locator('h1')).toHaveText('新NISA積立シミュレーター')
  await page.fill('#monthlyYen', '20000')
  await page.click('button[type="submit"]')
  await expect(page.locator('#headline')).toContainText('評価額')
  await context.setOffline(false)
})

test('innerHTML由来のXSSが起きない（入力にタグ文字列）', async ({ page }) => {
  await page.goto('/')
  await page.fill('#monthlyYen', '<img src=x onerror=window.__x=1>')
  await page.click('button[type="submit"]')
  expect(await page.evaluate(() => (window as unknown as { __x?: number }).__x)).toBeUndefined()
})

test('初期投資だけで生涯枠超過しても「0年目」と表示しない（Round2で検出）', async ({ page }) => {
  await page.goto('/')
  await page.fill('#initialYen', '20000000')
  await page.click('button[type="submit"]')
  await expect(page.locator('#limits')).toContainText('初期投資の時点で超過')
  await expect(page.locator('#limits')).not.toContainText('0年目')
})

test('逆算でも年利の範囲外を拒否する（Round2で検出）', async ({ page }) => {
  await page.goto('/')
  await page.fill('#annualRatePct', '999')
  await page.fill('#targetYen', '10000000')
  await page.click('#reverse-btn')
  await expect(page.locator('#reverse-out')).toContainText('正しく入力')
})
