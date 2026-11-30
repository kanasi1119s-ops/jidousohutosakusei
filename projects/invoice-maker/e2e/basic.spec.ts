import { expect, test } from '@playwright/test'
import fs from 'node:fs'

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test('日本語の見出し・ボタンが正しく表示される', async ({ page }) => {
  await expect(page.locator('h1')).toHaveText('請求書メーカー')
  await expect(page.getByRole('button', { name: 'この請求書を保存' })).toBeVisible()
  await expect(page.getByRole('button', { name: '印刷 / PDFで保存' })).toBeVisible()
  await expect(page.locator('.foot')).toContainText('税務・法律の助言ではありません')
})

test('入力に応じてプレビューの税額が計算される（全角数字も可）', async ({ page }) => {
  await page.fill('[data-issuer="name"]', '山田商店')
  await page.fill('[data-issuer="registrationNumber"]', 'Ｔ１２３４５６７８９０１２３')
  await page.fill('[data-inv="customer"]', '株式会社サンプル')
  await page.fill('[data-item-field="name"]', 'デザイン作業')
  await page.fill('[data-item-field="quantity"]', '２')
  await page.fill('[data-item-field="unitPrice"]', '１０，０００')
  const preview = page.locator('#preview')
  await expect(preview).toContainText('株式会社サンプル 御中')
  await expect(preview).toContainText('登録番号: T1234567890123')
  await expect(preview).toContainText('¥22,000')
  await expect(preview).toContainText('¥2,000')
  await expect(page.locator('#reg-hint')).toContainText('形式OK')
  await expect(page.locator('#problems li')).toHaveCount(0)
})

test('不足項目が警告表示される', async ({ page }) => {
  await expect(page.locator('#problems')).toContainText('登録番号')
  await expect(page.locator('#problems')).toContainText('宛名が未入力です')
})

test('XSS: HTMLとして解釈されない', async ({ page }) => {
  await page.fill('[data-inv="customer"]', '<img src=x onerror="window.__xss=1">')
  await expect(page.locator('#preview .to-name')).toContainText('<img src=x')
  expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined()
})

test('保存→再読み込みで復元され、一覧から開ける', async ({ page }) => {
  await page.fill('[data-issuer="name"]', '山田商店')
  await page.fill('[data-inv="customer"]', '保存テスト株式会社')
  await page.fill('[data-item-field="unitPrice"]', '5000')
  await page.getByRole('button', { name: 'この請求書を保存' }).click()
  await expect(page.locator('#status')).toHaveText('保存しました')
  await page.reload()
  await expect(page.locator('[data-issuer="name"]')).toHaveValue('山田商店')
  await expect(page.locator('#saved')).toContainText('保存テスト株式会社')
  await expect(page.locator('#saved')).toContainText('¥5,500')
  await page.getByRole('button', { name: '開く' }).click()
  await expect(page.locator('[data-inv="customer"]')).toHaveValue('保存テスト株式会社')
})

test('CSVはBOM付きUTF-8、ファイル名は英数字のみ', async ({ page }) => {
  await page.fill('[data-inv="customer"]', '株式会社CSV')
  await page.fill('[data-item-field="unitPrice"]', '1000')
  await page.getByRole('button', { name: 'この請求書を保存' }).click()
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '一覧をCSVでダウンロード' }).click()])
  expect(dl.suggestedFilename()).toMatch(/^invoices-\d{4}-\d{2}-\d{2}\.csv$/)
  const buf = fs.readFileSync((await dl.path()) as string)
  expect([...buf.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf])
  expect(buf.toString('utf-8')).toContain('株式会社CSV')
})

test('バックアップのエクスポート→全削除→インポートで往復できる', async ({ page }) => {
  await page.fill('[data-issuer="name"]', '往復テスト')
  await page.fill('[data-inv="customer"]', '往復宛先')
  await page.getByRole('button', { name: 'この請求書を保存' }).click()
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'バックアップ(JSON)をダウンロード' }).click()])
  expect(dl.suggestedFilename()).toMatch(/^invoice-maker-backup-\d{4}-\d{2}-\d{2}\.json$/)
  const file = (await dl.path()) as string
  page.once('dialog', (d) => d.accept())
  await page.locator('#saved').getByRole('button', { name: '削除' }).click()
  await expect(page.locator('#saved-empty')).toBeVisible()
  page.once('dialog', (d) => d.accept())
  await page.setInputFiles('#import-file', file)
  await expect(page.locator('#status')).toContainText('読み込みました')
  await expect(page.locator('#saved')).toContainText('往復宛先')
})

test('不正なバックアップは拒否される', async ({ page }) => {
  await page.setInputFiles('#import-file', { name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{"version":1,"issuer":1}') })
  await expect(page.locator('#status')).toContainText('読み込み失敗')
})

test('オフラインでも再読み込み後に動作する', async ({ page, context }) => {
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await page.reload() // SW制御下に入れる
  await page.waitForTimeout(500)
  await context.setOffline(true)
  await page.reload()
  await expect(page.locator('h1')).toHaveText('請求書メーカー')
  await page.fill('[data-inv="customer"]', 'オフライン宛先')
  await expect(page.locator('#preview')).toContainText('オフライン宛先')
  await context.setOffline(false)
})

test('375px幅で横スクロールが発生しない', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)
  expect(overflow).toBe(false)
})
