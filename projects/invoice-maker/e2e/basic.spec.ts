import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

async function fillBasic(page: import('@playwright/test').Page) {
  await page.fill('#issuer-name', '山田デザイン事務所')
  await page.fill('#issuer-reg', 'T1234567890123')
  await page.fill('#inv-number', 'INV-2026-001')
  await page.fill('#inv-customer', '株式会社サンプル')
  const row = page.locator('.item-row').first()
  await row.locator('.it-desc').fill('ロゴ制作')
  await row.locator('.it-qty').fill('2')
  await row.locator('.it-price').fill('１０，０００')
  await row.locator('.it-price').blur()
}

test('日本語の見出し・ボタン文言が正しく表示される', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('h1')).toHaveText('インボイス対応 請求書メーカー')
  await expect(page.getByText('登録不要')).toBeVisible()
  await expect(page.locator('#print')).toHaveText('印刷／PDFで保存')
  await expect(page.locator('#doc')).toContainText('請求書')
})

test('入力すると請求書プレビューと税額が更新される（全角数字も可）', async ({ page }) => {
  await page.goto('/')
  await fillBasic(page)
  await expect(page.locator('#doc-reg')).toHaveText('登録番号: T1234567890123')
  await expect(page.locator('#doc-total')).toContainText('¥22,000')
  await expect(page.locator('tr[data-rate="10"]')).toContainText('¥2,000')
})

test('軽減税率8%行を追加すると税率別に集計される', async ({ page }) => {
  await page.goto('/')
  await fillBasic(page)
  await page.click('#add-item')
  const row = page.locator('.item-row').nth(1)
  await row.locator('.it-desc').fill('お菓子')
  await row.locator('.it-price').fill('1000')
  await row.locator('.it-price').blur()
  await row.locator('.it-rate').selectOption('8')
  await expect(page.locator('tr[data-rate="8"]')).toContainText('¥80')
  await expect(page.locator('#doc')).toContainText('※ お菓子')
  await expect(page.locator('#doc-total')).toContainText('¥23,080')
})

test('不正な登録番号は警告される', async ({ page }) => {
  await page.goto('/')
  await page.fill('#issuer-reg', 'T123')
  await expect(page.locator('#reg-hint')).toContainText('形式が正しくありません')
})

test('保存→再読み込み後に復元される', async ({ page }) => {
  await page.goto('/')
  await fillBasic(page)
  await page.click('#save-invoice')
  await page.reload()
  await expect(page.locator('#inv-customer')).toHaveValue('株式会社サンプル')
  await expect(page.locator('#issuer-name')).toHaveValue('山田デザイン事務所')
  await expect(page.locator('#doc-total')).toContainText('¥22,000')
})

test('CSVがBOM付きUTF-8で英数字のファイル名・日本語ヘッダーを持つ', async ({ page }) => {
  await page.goto('/')
  await fillBasic(page)
  const dl = page.waitForEvent('download')
  await page.click('#export-csv')
  const download = await dl
  expect(download.suggestedFilename()).toMatch(/^INV-2026-001-\d{4}-\d{2}-\d{2}\.csv$/)
  const buf = fs.readFileSync((await download.path())!)
  expect([buf[0], buf[1], buf[2]]).toEqual([0xef, 0xbb, 0xbf])
  expect(buf.toString('utf-8')).toContain('請求書番号')
  expect(buf.toString('utf-8')).toContain('ロゴ制作')
})

test('バックアップのエクスポート→インポートの往復', async ({ page }) => {
  await page.goto('/')
  await fillBasic(page)
  const dl = page.waitForEvent('download')
  await page.click('#export-json')
  const path = (await (await dl).path())!
  expect(fs.readFileSync(path).toString('utf-8')).toContain('山田デザイン事務所')

  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await expect(page.locator('#issuer-name')).toHaveValue('')
  await page.setInputFiles('#import-json', path)
  await expect(page.locator('#notice')).toContainText('読み込みました')
  await expect(page.locator('#issuer-name')).toHaveValue('山田デザイン事務所')
  await expect(page.locator('#inv-customer')).toHaveValue('株式会社サンプル')
})

test('不正なJSONのインポートは日本語のエラーを表示し、既存データを壊さない', async ({ page }) => {
  await page.goto('/')
  await fillBasic(page)
  await page.click('#save-invoice')
  // テスト環境のロケールによっては非ASCIIパスがsetInputFilesで解決できないため、ASCIIの一時ディレクトリを使う
  const bad = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'invm-')), 'bad.json')
  fs.writeFileSync(bad, '{"format":"other"}')
  await page.setInputFiles('#import-json', bad)
  await expect(page.locator('#notice')).toContainText('形式が不正')
  await page.reload()
  await expect(page.locator('#issuer-name')).toHaveValue('山田デザイン事務所')
})

test('XSS: 入力したHTMLはそのまま文字として表示される', async ({ page }) => {
  await page.goto('/')
  await page.fill('#inv-customer', '<img src=x onerror="window.__xss=1">')
  await expect(page.locator('#doc img')).toHaveCount(0)
  expect(await page.evaluate(() => (window as any).__xss)).toBeUndefined()
})

test('オフライン（ネットワーク切断）でもコア機能が動作する', async ({ page, context }) => {
  await page.goto('/')
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, { timeout: 10000 })
  await context.setOffline(true)
  await page.reload()
  await expect(page.locator('h1')).toHaveText('インボイス対応 請求書メーカー')
  await fillBasic(page)
  await expect(page.locator('#doc-total')).toContainText('¥22,000')
  await context.setOffline(false)
})

test('スマホ幅でも横スクロールが発生しない', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await page.goto('/')
  await fillBasic(page)
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow).toBeLessThanOrEqual(0)
})

test('範囲外の数量・単価は拒否され、直前の値に戻る', async ({ page }) => {
  await page.goto('/')
  const row = page.locator('.item-row').first()
  await row.locator('.it-price').fill('1000')
  await row.locator('.it-price').blur()
  await row.locator('.it-price').fill('99999999999')
  await row.locator('.it-price').blur()
  await expect(row.locator('.it-price')).toHaveValue('1000')
  await expect(page.locator('#notice')).toContainText('以内')
  await row.locator('.it-qty').fill('１０００００')
  await row.locator('.it-qty').blur()
  await expect(row.locator('.it-qty')).toHaveValue('1')
})
