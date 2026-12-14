import { test, expect } from '@playwright/test'

test('必須項目が空のままCSV出力するとエラー表示になりクラッシュしない', async ({ page }) => {
  await page.goto('/')
  await page.click('#export-csv')
  await expect(page.locator('#errors')).toContainText('発行者')
  await expect(page.locator('#errors')).toContainText('請求先')
  await expect(page.locator('#errors')).toContainText('取引年月日')
})

test('登録番号の形式不正はエラーになり、全角入力は正規化される', async ({ page }) => {
  await page.goto('/')
  await page.fill('#registrationNumber', 'T123')
  await page.click('#print')
  await expect(page.locator('#errors')).toContainText('登録番号')
  await page.fill('#registrationNumber', 'Ｔ１２３４５６７８９０１２３')
  await expect(page.locator('#preview')).toContainText('T1234567890123')
})

test('全角数字の単価・巨大な数値でも計算できる', async ({ page }) => {
  await page.goto('/')
  await page.fill('[aria-label="単価 1"]', '１,０００')
  await expect(page.locator('#preview')).toContainText('¥1,100')
  await page.fill('[aria-label="単価 1"]', '9000000000')
  await expect(page.locator('#preview')).toContainText('¥9,900,000,000')
})

test('HTMLを含む入力は文字列として表示され実行されない', async ({ page }) => {
  await page.goto('/')
  await page.fill('#clientName', '<img src=x onerror="window.__xss=1">')
  await expect(page.locator('#preview .client')).toContainText('<img src=x')
  expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined()
})

test('スマホ幅・PC幅で横スクロールが発生しない', async ({ page }) => {
  await page.goto('/')
  for (const width of [375, 1280]) {
    await page.setViewportSize({ width, height: 800 })
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)
    expect(overflow).toBe(false)
  }
})

test('オフライン（ネットワーク切断）でもコア機能が動作する', async ({ page, context }) => {
  await page.goto('/')
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, { timeout: 10000 })
  await context.setOffline(true)
  await page.reload()
  await expect(page.locator('h1')).toHaveText('請求書ジェネレーター')
  await page.fill('[aria-label="単価 1"]', '1000')
  await expect(page.locator('#preview')).toContainText('¥1,100')
  await context.setOffline(false)
})
