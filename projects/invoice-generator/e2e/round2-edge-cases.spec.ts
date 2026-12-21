import { test, expect } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => localStorage.clear())
  await page.reload()
})

test('負の数量・空の単価でエラーが表示され保存できない', async ({ page }) => {
  const row = page.locator('#items-body tr').first()
  await row.locator('.it-qty').fill('-1')
  await expect(page.locator('#errors')).toContainText('数量は0以上')
  await row.locator('.it-qty').fill('1')
  await row.locator('.it-price').fill('')
  await expect(page.locator('#errors')).toContainText('単価は0以上')
  await page.click('#save-invoice')
  await expect(page.locator('#status')).toContainText('保存できません')
  await expect(page.locator('#saved-body tr')).toHaveCount(0)
})

test('巨大な金額はエラーになりクラッシュしない', async ({ page }) => {
  const row = page.locator('#items-body tr').first()
  await row.locator('.it-qty').fill('1000000')
  await row.locator('.it-price').fill('1000000')
  await expect(page.locator('#errors')).toContainText('金額が大きすぎます')
})

test('HTMLを含む入力がそのまま文字として表示され実行されない', async ({ page }) => {
  await page.fill('#inv-client', '<img src=x onerror="window.__xss=1">')
  await expect(page.locator('#preview')).toContainText('<img src=x')
  expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined()
  expect(await page.locator('#preview img').count()).toBe(0)
})

test('不正なバックアップファイルはエラー表示になりデータを壊さない', async ({ page }) => {
  const fs = await import('node:fs')
  const os = await import('node:os')
  const path = await import('node:path')
  const bad = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ig-')), 'bad.json')
  fs.writeFileSync(bad, 'これはJSONではありません', 'utf-8')
  await page.setInputFiles('#import-json', bad)
  await expect(page.locator('#status')).toContainText('JSON')
})

test('保存した請求書がリロード後も復元され、開いて編集できる', async ({ page }) => {
  await page.fill('#inv-client', '復元テスト株式会社')
  const row = page.locator('#items-body tr').first()
  await row.locator('.it-desc').fill('作業')
  await row.locator('.it-price').fill('2000')
  await page.click('#save-invoice')
  await page.reload()
  await expect(page.locator('#saved-body')).toContainText('復元テスト株式会社')
  await page.click('.saved-open')
  await expect(page.locator('#inv-client')).toHaveValue('復元テスト株式会社')
  await expect(page.locator('#preview')).toContainText('¥2,200')
})

test('明細を削除でき、保存済み請求書も削除できる', async ({ page }) => {
  page.on('dialog', (d) => d.accept())
  await page.click('#add-item')
  await expect(page.locator('#items-body tr')).toHaveCount(2)
  await page.locator('.it-del').nth(1).click()
  await expect(page.locator('#items-body tr')).toHaveCount(1)
  await page.click('#save-invoice')
  await page.click('.saved-del')
  await expect(page.locator('#saved-body tr')).toHaveCount(0)
})

test('スマホ幅・PC幅でページ全体の横スクロールが出ない', async ({ page }) => {
  for (const w of [375, 1280]) {
    await page.setViewportSize({ width: w, height: 900 })
    await page.goto('/')
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)
    expect(overflow, `width=${w}`).toBe(false)
  }
})

test('オフライン（ネットワーク切断）でも動作する', async ({ page, context }) => {
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, { timeout: 10000 })
  await context.setOffline(true)
  await page.reload()
  await expect(page.locator('h1')).toHaveText('請求書ジェネレーター')
  const row = page.locator('#items-body tr').first()
  await row.locator('.it-price').fill('1000')
  await expect(page.locator('#preview')).toContainText('¥1,100')
  await context.setOffline(false)
})
