import { test, expect, type Page } from '@playwright/test'
import fs from 'node:fs'

async function fillBasic(page: Page) {
  await page.fill('#issuer-name', '山田デザイン事務所')
  await page.fill('#issuer-reg', 'Ｔ１２３４５６７８９０１２３')
  await page.fill('#inv-client', '株式会社サンプル 御中')
  await page.fill('[aria-label="品名1"]', 'Webサイト制作費')
  await page.fill('[aria-label="数量1"]', '１')
  await page.fill('[aria-label="単価1"]', '１０００００')
}

test('日本語の見出しが正しく表示される', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('h1')).toHaveText('インボイス請求書メーカー')
  await expect(page.getByText('登録不要').first()).toBeVisible()
  await expect(page.locator('#preview .doc-title')).toHaveText('請求書')
})

test('全角入力でも税額が計算されプレビューに反映される', async ({ page }) => {
  await page.goto('/')
  await fillBasic(page)
  await expect(page.locator('#preview .grand')).toContainText('¥110,000')
  await expect(page.locator('#preview')).toContainText('消費税 ¥10,000')
  await expect(page.locator('#errors')).toHaveText('')
})

test('登録番号が無いと適格請求書の要件警告が出る', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('#errors')).toContainText('登録番号')
})

test('保存→再読み込み後に復元される', async ({ page }) => {
  await page.goto('/')
  await fillBasic(page)
  await page.click('#save')
  await expect(page.locator('#status')).toContainText('保存しました')
  await page.reload()
  await expect(page.locator('#saved-list li')).toHaveCount(1)
  await expect(page.locator('#issuer-name')).toHaveValue('山田デザイン事務所')
})

test('CSVはBOM付きUTF-8で日本語を含む', async ({ page }) => {
  await page.goto('/')
  await fillBasic(page)
  await page.click('#save')
  const dl = page.waitForEvent('download')
  await page.click('#export-csv')
  const d = await dl
  expect(d.suggestedFilename()).toMatch(/^invoice-list-\d{4}-\d{2}-\d{2}\.csv$/)
  const buf = fs.readFileSync((await d.path())!)
  expect([...buf.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf])
  expect(buf.toString('utf-8')).toContain('請求番号')
  expect(buf.toString('utf-8')).toContain('株式会社サンプル 御中')
})

test('JSONバックアップの往復で復元できる', async ({ page }) => {
  await page.goto('/')
  await fillBasic(page)
  await page.click('#save')
  const dl = page.waitForEvent('download')
  await page.click('#export-json')
  const d = await dl
  expect(d.suggestedFilename()).toMatch(/^invoice-maker-backup-\d{4}-\d{2}-\d{2}\.json$/)
  const path = (await d.path())!
  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await expect(page.locator('#saved-list li')).toHaveCount(1) // 空データでも「なし」表示のli
  await expect(page.locator('#saved-list li.empty')).toBeVisible()
  await page.setInputFiles('#import-file', path)
  await expect(page.locator('#status')).toContainText('1件')
  await expect(page.locator('#saved-list li:not(.empty)')).toHaveCount(1)
  await expect(page.locator('#issuer-name')).toHaveValue('山田デザイン事務所')
})

test('不正なJSONの読み込みはエラー表示でデータを壊さない', async ({ page }) => {
  await page.goto('/')
  await fillBasic(page)
  await page.click('#save')
  await page.setInputFiles('#import-file', { name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{"version":9}') })
  await expect(page.locator('#status')).toContainText('失敗')
  await expect(page.locator('#saved-list li:not(.empty)')).toHaveCount(1)
})

test('悪意ある文字列がHTMLとして解釈されない', async ({ page }) => {
  await page.goto('/')
  await page.fill('#inv-client', '<img src=x onerror="window.__xss=1">')
  await page.fill('#inv-notes', '<script>window.__xss=1</script>')
  expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined()
  await expect(page.locator('#preview img')).toHaveCount(0)
})
