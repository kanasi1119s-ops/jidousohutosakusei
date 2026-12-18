import { expect, test, type Page } from '@playwright/test'
import fs from 'node:fs'

async function fillBasics(page: Page) {
  await page.locator('#issuer-details summary').click()
  await page.fill('#i-name', '山田 太郎')
  await page.fill('#i-registrationNumber', 'T1234567890123')
  await page.fill('#i-bank', '○○銀行 △△支店 普通 1234567')
  await page.fill('#f-clientName', '株式会社サンプル')
  await page.fill('#f-subject', 'ウェブサイト制作費')
  await page.locator('[data-item="name"]').first().fill('デザイン費')
  await page.locator('[data-item="unitPrice"]').first().fill('100000')
}

test('日本語の見出し・ボタンが正しく表示される', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '請求書メーカー', level: 1 })).toBeVisible()
  await expect(page.getByRole('button', { name: '印刷 / PDFで保存' })).toBeVisible()
  await expect(page.getByText('登録不要').first()).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'ja')
})

test('入力すると請求書プレビューに税率ごとの内訳と合計が出る', async ({ page }) => {
  await page.goto('/')
  await fillBasics(page)
  const preview = page.locator('#preview')
  await expect(preview).toContainText('株式会社サンプル 御中')
  await expect(preview).toContainText('登録番号: T1234567890123')
  await expect(preview).toContainText('¥110,000')
  await expect(preview).toContainText('¥10,000')
  // 軽減税率の行を追加
  await page.click('#btn-add-item')
  const row = page.locator('tr[data-item-id]').nth(1)
  await row.locator('[data-item="name"]').fill('お茶')
  await row.locator('[data-item="unitPrice"]').fill('1000')
  await row.locator('[data-item="taxRate"]').selectOption('8')
  await expect(preview).toContainText('8%（軽減税率）対象')
  await expect(preview).toContainText('※ は軽減税率（8%）の対象品目です。')
  await expect(preview).toContainText('¥111,080')
})

test('リロード後も入力内容が復元される（自動保存）', async ({ page }) => {
  await page.goto('/')
  await fillBasics(page)
  await page.reload()
  await expect(page.locator('#f-clientName')).toHaveValue('株式会社サンプル')
  await expect(page.locator('#preview')).toContainText('¥110,000')
})

test('源泉徴収を有効にすると請求額から差し引かれる', async ({ page }) => {
  await page.goto('/')
  await fillBasics(page)
  await page.check('#f-withholding')
  await expect(page.locator('#preview')).toContainText('源泉徴収税額')
  await expect(page.locator('#preview .grand')).toContainText('¥99,790')
})

test('請求書一覧CSVが BOM付きUTF-8 でダウンロードされ、日本語が含まれる', async ({ page }) => {
  await page.goto('/')
  await fillBasics(page)
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#btn-export-csv')])
  expect(download.suggestedFilename()).toMatch(/^invoice-list-\d{4}-\d{2}-\d{2}\.csv$/)
  const path = await download.path()
  const buf = fs.readFileSync(path)
  expect([...buf.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf])
  const text = buf.toString('utf-8')
  expect(text).toContain('請求書番号')
  expect(text).toContain('株式会社サンプル')
  expect(text).not.toContain('\uFFFD')
})

test('バックアップJSONの保存→全データ削除→読み込みで復元できる', async ({ page }) => {
  await page.goto('/')
  await fillBasics(page)
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#btn-export-json')])
  expect(download.suggestedFilename()).toMatch(/^invoice-maker-backup-\d{4}-\d{2}-\d{2}\.json$/)
  const path = await download.path()
  const raw = fs.readFileSync(path)
  expect(raw[0]).not.toBe(0xef) // JSONはBOMなし
  expect(raw.toString('utf-8')).toContain('株式会社サンプル')

  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await expect(page.locator('#f-clientName')).toHaveValue('')

  page.once('dialog', (d) => d.accept())
  await page.setInputFiles('#import-file', path)
  await expect(page.locator('#f-clientName')).toHaveValue('株式会社サンプル')
  await expect(page.locator('#issuer-details input[data-issuer="name"]')).toHaveValue('山田 太郎')
  await expect(page.locator('#preview')).toContainText('¥110,000')
})

test('新規作成・複製・削除ができる', async ({ page }) => {
  await page.goto('/')
  await fillBasics(page)
  await page.click('#btn-duplicate')
  await expect(page.locator('#invoice-list li')).toHaveCount(2)
  await page.click('#btn-new')
  await expect(page.locator('#invoice-list li')).toHaveCount(3)
  page.once('dialog', (d) => d.accept())
  await page.click('#btn-delete')
  await expect(page.locator('#invoice-list li')).toHaveCount(2)
})

test('印刷表示では操作UIが隠れ、請求書だけが残る', async ({ page }) => {
  await page.goto('/')
  await fillBasics(page)
  await page.emulateMedia({ media: 'print' })
  await expect(page.locator('#list-panel')).toBeHidden()
  await expect(page.locator('#btn-print')).toBeHidden()
  await expect(page.locator('#preview')).toBeVisible()
})
