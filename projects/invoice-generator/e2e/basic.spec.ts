import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

async function fill(page: import('@playwright/test').Page) {
  await page.fill('#issuerName', '山田デザイン事務所')
  await page.fill('#regNo', 'T1234567890123')
  await page.fill('#clientName', '株式会社サンプル')
  await page.fill('#invoiceNo', 'INV-001')
  await page.locator('.i-name').first().fill('ロゴ制作')
  await page.locator('.i-qty').first().fill('２')
  await page.locator('.i-unit').first().fill('10,500')
}

test('日本語の見出しが正しく表示される', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('h1')).toHaveText('インボイス請求書ジェネレーター')
  await expect(page.getByText('登録不要').first()).toBeVisible()
  await expect(page.getByRole('button', { name: 'PDFとして保存（印刷）' })).toBeVisible()
})

test('入力すると請求書プレビューと税額が更新される', async ({ page }) => {
  await page.goto('/')
  await fill(page)
  await expect(page.locator('#p-total')).toHaveText('¥23,100')
  await expect(page.locator('#p-reg')).toContainText('T1234567890123')
  await expect(page.locator('#p-client')).toHaveText('株式会社サンプル')
  await page.getByRole('button', { name: '明細を追加' }).click()
  await page.locator('.i-unit').nth(1).fill('100')
  await page.locator('.i-rate').nth(1).selectOption('8')
  await expect(page.locator('#p-rates tr')).toHaveCount(2)
  await expect(page.locator('#p-total')).toHaveText('¥23,208')
})

test('異常入力でエラーが表示される', async ({ page }) => {
  await page.goto('/')
  await page.fill('#regNo', 'X123')
  await page.locator('.i-qty').first().fill('abc')
  await expect(page.locator('#errors')).toContainText('登録番号')
  await expect(page.locator('#errors')).toContainText('数量は数値')
})

test('明細CSVはBOM付きUTF-8でファイル名は英数字', async ({ page }) => {
  await page.goto('/')
  await fill(page)
  const dl = page.waitForEvent('download')
  await page.click('#export-csv')
  const d = await dl
  expect(d.suggestedFilename()).toBe('invoice-items-INV-001.csv')
  const buf = fs.readFileSync((await d.path())!)
  expect([...buf.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf])
  expect(buf.toString('utf8')).toContain('ロゴ制作')
})

test('JSON保存→読込の往復と再読み込み後の復元', async ({ page }) => {
  await page.goto('/')
  await fill(page)
  const dl = page.waitForEvent('download')
  await page.click('#export-json')
  const d = await dl
  const p = (await d.path())!
  await page.reload()
  await expect(page.locator('#clientName')).toHaveValue('株式会社サンプル')
  await page.click('#reset')
  await expect(page.locator('#clientName')).toHaveValue('')
  await page.setInputFiles('#import-json', p)
  await expect(page.locator('#clientName')).toHaveValue('株式会社サンプル')
  await expect(page.locator('#p-total')).toHaveText('¥23,100')
})

test('不正なJSONの読込はエラー表示でデータを壊さない', async ({ page }, info) => {
  await page.goto('/')
  await fill(page)
  const bad = path.join(os.tmpdir(), `bad-${info.project.name}.json`)
  
  fs.writeFileSync(bad, '{"x":1}')
  await page.setInputFiles('#import-json', bad)
  await expect(page.locator('#errors')).toContainText('形式が不正')
  await expect(page.locator('#clientName')).toHaveValue('株式会社サンプル')
})

test('明細が1件のとき削除できない／HTMLは文字列として扱う', async ({ page }) => {
  await page.goto('/')
  await page.locator('.i-name').first().fill('<img src=x onerror=alert(1)>')
  await expect(page.locator('#p-items img')).toHaveCount(0)
  await page.locator('.i-del').first().click()
  await expect(page.locator('.item-row')).toHaveCount(1)
})

test('オフラインでも動作する', async ({ page, context }) => {
  await page.goto('/')
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await page.reload()
  await context.setOffline(true)
  await page.reload()
  await expect(page.locator('h1')).toHaveText('インボイス請求書ジェネレーター')
  await fill(page)
  await expect(page.locator('#p-total')).toHaveText('¥23,100')
})
