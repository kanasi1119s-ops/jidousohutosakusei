import { test, expect, type Page } from '@playwright/test'
import fs from 'node:fs'

async function fillFirstItem(page: Page, desc: string, qty: string, price: string, rate = '10') {
  const row = page.locator('#items-body tr').first()
  await row.locator('.it-desc').fill(desc)
  await row.locator('.it-qty').fill(qty)
  await row.locator('.it-price').fill(price)
  await row.locator('.it-rate').selectOption(rate)
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => localStorage.clear())
  await page.reload()
})

test('日本語の見出しとラベルが正しく表示される', async ({ page }) => {
  await expect(page.locator('h1')).toHaveText('請求書ジェネレーター')
  await expect(page.getByText('登録不要・オフライン対応')).toBeVisible()
  await expect(page.getByRole('button', { name: '明細を追加' })).toBeVisible()
  await expect(page.locator('#preview h2')).toHaveText('請求書')
})

test('明細を入力すると税率別の合計がプレビューに出る', async ({ page }) => {
  await page.fill('#inv-client', '株式会社テスト')
  await fillFirstItem(page, 'ウェブ制作', '2', '1000', '10')
  await page.click('#add-item')
  const second = page.locator('#items-body tr').nth(1)
  await second.locator('.it-desc').fill('弁当')
  await second.locator('.it-qty').fill('3')
  await second.locator('.it-price').fill('500')
  await second.locator('.it-rate').selectOption('8')
  const pv = page.locator('#preview')
  await expect(pv).toContainText('株式会社テスト 御中')
  await expect(pv).toContainText('10%対象 小計（税抜）')
  await expect(pv).toContainText('8%対象 小計（税抜）')
  await expect(pv).toContainText('合計（税込）')
  await expect(pv).toContainText('¥3,820')
  await expect(pv).toContainText('※は軽減税率（8%）対象')
})

test('全角数字と円記号の入力を受け付ける', async ({ page }) => {
  await fillFirstItem(page, '作業', '１０', '￥１，５００')
  await expect(page.locator('#items-body tr .it-amount').first()).toHaveText('¥15,000')
})

test('源泉徴収ありで差引請求額が表示される', async ({ page }) => {
  await fillFirstItem(page, '原稿料', '1', '100000')
  await page.selectOption('#inv-withholding', 'yes')
  await expect(page.locator('#preview')).toContainText('源泉徴収税額（目安）')
  await expect(page.locator('#preview')).toContainText('¥99,790')
})

test('登録番号が未入力・不正のとき警告が出る', async ({ page }) => {
  await expect(page.locator('#warnings')).toContainText('登録番号が未入力')
  await page.fill('#issuer-reg', 'T123')
  await expect(page.locator('#warnings')).toContainText('13桁')
  await page.fill('#issuer-reg', 'ｔ１２３４５６７８９０１２３')
  await expect(page.locator('#warnings')).not.toContainText('13桁')
  await expect(page.locator('#preview')).toContainText('登録番号: T1234567890123')
})

test('保存した請求書の一覧CSVがBOM付きUTF-8で日本語を含む', async ({ page }) => {
  await page.fill('#inv-client', '株式会社テスト')
  await fillFirstItem(page, '作業', '1', '1000')
  await page.click('#save-invoice')
  await expect(page.locator('#saved-body tr')).toHaveCount(1)

  const dl = page.waitForEvent('download')
  await page.click('#export-csv')
  const download = await dl
  expect(download.suggestedFilename()).toMatch(/^invoice-list-\d{4}-\d{2}-\d{2}\.csv$/)
  const buf = fs.readFileSync((await download.path())!)
  expect([buf[0], buf[1], buf[2]]).toEqual([0xef, 0xbb, 0xbf])
  const text = buf.toString('utf-8')
  expect(text).toContain('請求書番号')
  expect(text).toContain('株式会社テスト')
  expect(text).not.toContain('\uFFFD')
})

test('バックアップのエクスポート→全消去→インポートで復元できる', async ({ page }) => {
  await page.fill('#issuer-name', '山田太郎')
  await page.fill('#inv-client', '株式会社テスト')
  await fillFirstItem(page, '作業', '1', '1000')
  await page.click('#save-invoice')

  const dl = page.waitForEvent('download')
  await page.click('#export-json')
  const download = await dl
  expect(download.suggestedFilename()).toMatch(/^invoice-generator-backup-\d{4}-\d{2}-\d{2}\.json$/)
  const path = (await download.path())!

  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await expect(page.locator('#saved-body tr')).toHaveCount(0)

  await page.setInputFiles('#import-json', path)
  await expect(page.locator('#saved-body tr')).toHaveCount(1)
  await expect(page.locator('#issuer-name')).toHaveValue('山田太郎')
  await expect(page.locator('#saved-body')).toContainText('株式会社テスト')
})
