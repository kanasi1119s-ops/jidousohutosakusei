import { test, expect, type Page } from '@playwright/test'
import fs from 'node:fs'

async function fillBasic(page: Page): Promise<void> {
  await page.fill('#issuerName', '山田デザイン事務所')
  await page.fill('#registrationNumber', 'T1234567890123')
  await page.fill('#clientName', '株式会社テスト商事')
  await page.fill('#invoiceNumber', 'INV-001')
  await page.fill('#issueDate', '2026-12-14')
  await page.fill('#transactionDate', '2026年12月分')
  await page.fill('[aria-label="品名 1"]', 'ロゴ制作')
  await page.fill('[aria-label="数量 1"]', '1')
  await page.fill('[aria-label="単価 1"]', '105')
  await page.click('#add-item')
  await page.fill('[aria-label="品名 2"]', '資料印刷')
  await page.fill('[aria-label="単価 2"]', '105')
}

test('日本語の見出し・ボタンが正しく表示される', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('h1')).toHaveText('請求書ジェネレーター')
  await expect(page.locator('#print')).toHaveText('印刷 / PDFとして保存')
  await expect(page.locator('#export-csv')).toHaveText('CSVでダウンロード')
  await expect(page.locator('#preview h2')).toHaveText('請求書')
})

test('税率ごとに合計してから消費税を1回だけ端数処理する', async ({ page }) => {
  await page.goto('/')
  await fillBasic(page)
  const preview = page.locator('#preview')
  await expect(preview).toContainText('山田デザイン事務所')
  await expect(preview).toContainText('T1234567890123')
  await expect(preview).toContainText('消費税 ¥21')
  await expect(preview).toContainText('¥231')
})

test('CSVはBOM付きUTF-8で、ファイル名は英数字のみ', async ({ page }) => {
  await page.goto('/')
  await fillBasic(page)
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#export-csv')])
  expect(dl.suggestedFilename()).toBe('invoice-INV-001-2026-12-14.csv')
  const buf = fs.readFileSync((await dl.path())!)
  expect([...buf.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf])
  expect(buf.toString('utf-8')).toContain('山田デザイン事務所')
})

test('入力は再読み込み後も復元され、JSONエクスポート→インポートで往復できる', async ({ page }) => {
  await page.goto('/')
  await fillBasic(page)
  await page.reload()
  await expect(page.locator('#clientName')).toHaveValue('株式会社テスト商事')
  await expect(page.locator('[aria-label="品名 2"]')).toHaveValue('資料印刷')

  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#export-json')])
  const path = (await dl.path())!
  page.once('dialog', (d) => d.accept())
  await page.click('#reset')
  await expect(page.locator('#clientName')).toHaveValue('')
  await page.setInputFiles('#import-file', path)
  await expect(page.locator('#clientName')).toHaveValue('株式会社テスト商事')
  await expect(page.locator('#preview')).toContainText('¥231')
})
