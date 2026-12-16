import { test, expect } from '@playwright/test'
import fs from 'node:fs'

async function fillFirstItem(page: import('@playwright/test').Page, name: string, qty: string, price: string) {
  const row = page.locator('.item-row').first()
  await row.locator('input').nth(0).fill(name)
  await row.locator('input').nth(1).fill(qty)
  await row.locator('input').nth(3).fill(price)
}

test('日本語の見出し・ボタンが正しく表示される', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('h1')).toHaveText('請求書ジェネレーター')
  await expect(page.locator('#btn-print')).toHaveText('印刷 / PDF保存')
  await expect(page.locator('.disclaimer')).toContainText('税務・法律上の助言ではありません')
  const html = await page.content()
  expect(html).not.toContain('\uFFFD')
})

test('明細を入力すると税率ごとの消費税と合計がプレビューに反映される', async ({ page }) => {
  await page.goto('/')
  await fillFirstItem(page, '設計費', '１', '１０，０００')
  await expect(page.locator('#pv-total-value')).toHaveText('¥11,000')
  await page.click('#add-item')
  const row = page.locator('.item-row').nth(1)
  await row.locator('input').nth(0).fill('弁当')
  await row.locator('input').nth(3).fill('1000')
  await row.locator('select').selectOption('8')
  await expect(page.locator('#pv-total-value')).toHaveText('¥12,080')
  await expect(page.locator('#preview')).toContainText('8% 消費税')
})

test('源泉徴収をオンにすると差引請求額が表示される', async ({ page }) => {
  await page.goto('/')
  await fillFirstItem(page, '原稿料', '1', '100000')
  await page.check('#withholding')
  await expect(page.locator('#preview')).toContainText('源泉徴収税額')
  await expect(page.locator('#preview')).toContainText('¥99,790')
})

test('CSVはBOM付きUTF-8でファイル名は英数字のみ', async ({ page }) => {
  await page.goto('/')
  await fillFirstItem(page, '設計費', '1', '5000')
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#btn-csv')])
  expect(download.suggestedFilename()).toMatch(/^invoice-items-\d{4}-\d{2}-\d{2}\.csv$/)
  const buf = fs.readFileSync((await download.path())!)
  expect([...buf.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf])
  expect(buf.toString('utf8')).toContain('設計費')
})

test('入力はリロード後も復元される', async ({ page }) => {
  await page.goto('/')
  await page.fill('#client-name', '株式会社サンプル')
  await page.fill('#issuer-name', 'テスト太郎')
  await page.reload()
  await expect(page.locator('#client-name')).toHaveValue('株式会社サンプル')
  await expect(page.locator('#preview')).toContainText('テスト太郎')
})

test('バックアップ(JSON)の書き出し→削除→読み込みで復元できる', async ({ page }) => {
  await page.goto('/')
  await page.fill('#client-name', '往復テスト商事')
  await fillFirstItem(page, '品目A', '2', '3000')
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#btn-json')])
  expect(download.suggestedFilename()).toMatch(/^invoice-backup-\d{4}-\d{2}-\d{2}\.json$/)
  const file = (await download.path())!
  const json = JSON.parse(fs.readFileSync(file, 'utf8'))
  expect(json.invoices[0].clientName).toBe('往復テスト商事')

  page.once('dialog', (d) => d.accept())
  await page.click('#btn-del')
  await expect(page.locator('#client-name')).toHaveValue('')
  await page.setInputFiles('#import-file', file)
  await expect(page.locator('#status')).toContainText('1件の請求書を読み込みました')
  await expect(page.locator('#client-name')).toHaveValue('往復テスト商事')
  await expect(page.locator('#pv-total-value')).toHaveText('¥6,600')
})
