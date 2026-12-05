import { test, expect, type Page } from '@playwright/test'
import fs from 'node:fs'

async function fillBasic(page: Page) {
  await page.fill('#issuerName', '山田デザイン事務所')
  await page.fill('#regNo', 'T1234567890123')
  await page.fill('#clientName', '株式会社サンプル')
  await page.fill('#invNumber', '2026-001')
  await page.fill('.it-name', 'ロゴ制作')
  await page.fill('.it-qty', '１')
  await page.fill('.it-price', '１０，０００')
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => localStorage.clear())
  await page.reload()
})

test('日本語の見出しが正しく表示される', async ({ page }) => {
  await expect(page.locator('h1')).toHaveText('インボイス請求書メーカー')
  await expect(page.locator('#addItem')).toHaveText('明細を追加')
  await expect(page.locator('.doc-title')).toHaveText('請求書')
})

test('入力すると税率別の集計とご請求額が表示される（全角数字OK）', async ({ page }) => {
  await fillBasic(page)
  await expect(page.locator('#doc-summary')).toContainText('1,000円')
  await expect(page.locator('.doc-total')).toContainText('11,000円')
  await expect(page.locator('.issuer')).toContainText('登録番号: T1234567890123')
  await expect(page.locator('#errors')).toHaveText('')
})

test('複数税率の明細を追加できる', async ({ page }) => {
  await fillBasic(page)
  await page.click('#addItem')
  const rows = page.locator('.item-row')
  await rows.nth(1).locator('.it-name').fill('お菓子')
  await rows.nth(1).locator('.it-price').fill('500')
  await rows.nth(1).locator('.it-rate').selectOption('8')
  await expect(page.locator('#doc-summary')).toContainText('8%（軽減税率）')
  await expect(page.locator('.doc-total')).toContainText('11,540円')
})

test('CSVはBOM付きUTF-8で英数字のファイル名', async ({ page }) => {
  await fillBasic(page)
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#csv')])
  expect(dl.suggestedFilename()).toMatch(/^[A-Za-z0-9_.-]+\.csv$/)
  const buf = fs.readFileSync(await dl.path())
  expect([...buf.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf])
  expect(buf.toString('utf-8')).toContain('株式会社サンプル')
})

test('保存→リロード後も復元され、JSONの往復ができる', async ({ page }) => {
  await fillBasic(page)
  await page.click('#saveInvoice')
  await expect(page.locator('#savedList')).toContainText('2026-001')
  await page.reload()
  await expect(page.locator('#clientName')).toHaveValue('株式会社サンプル')

  await page.locator('summary', { hasText: 'バックアップ' }).click()
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#exportJson')])
  const file = await dl.path()
  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await expect(page.locator('#clientName')).toHaveValue('')
  await page.setInputFiles('#importJson', file)
  await expect(page.locator('#importMsg')).toContainText('インポートしました')
  await expect(page.locator('#clientName')).toHaveValue('株式会社サンプル')
  await expect(page.locator('#savedList')).toContainText('2026-001')
})

test('不正なJSONはエラー表示でクラッシュしない', async ({ page }) => {
  await page.setInputFiles('#importJson', { name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{oops') })
  await expect(page.locator('#importMsg')).toContainText('JSON')
  await expect(page.locator('h1')).toBeVisible()
})
