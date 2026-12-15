import { expect, test } from '@playwright/test'
import fs from 'node:fs'
import { fillItem } from './helpers'

test('日本語の見出し・ボタン文言が正しく表示される', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('h1')).toHaveText('インボイス対応 請求書メーカー')
  await expect(page.getByText('登録不要').first()).toBeVisible()
  await expect(page.locator('#print')).toHaveText('印刷 / PDFとして保存')
  await expect(page.locator('#export-csv')).toHaveText('明細をCSVで保存')
  await expect(page.locator('.pv-title')).toHaveText('請求書')
})

test('明細を入力すると税率ごとの消費税とプレビューが更新される', async ({ page }) => {
  await page.goto('/')
  await page.fill('#issuerName', '山田デザイン事務所')
  await page.fill('#registrationNumber', 'T1234567890123')
  await page.fill('#clientName', '株式会社サンプル')
  await fillItem(page, 0, 'ロゴ制作', '1', '100000', '10')
  await page.click('#add-item')
  await fillItem(page, 1, 'お菓子', '2', '500', '8')

  await expect(page.locator('#pv-total-amount')).toHaveText('¥111,080')
  const preview = page.locator('#preview')
  await expect(preview).toContainText('株式会社サンプル 御中')
  await expect(preview).toContainText('登録番号: T1234567890123')
  await expect(preview).toContainText('お菓子 ※')
  await expect(preview).toContainText('8%対象（軽減税率）')
  await expect(page.locator('#warnings')).not.toContainText('登録番号が未入力')
})

test('源泉徴収を差し引いた請求額が表示される', async ({ page }) => {
  await page.goto('/')
  await fillItem(page, 0, 'デザイン', '1', '100000', '10')
  await page.check('#withholding')
  await expect(page.locator('#pv-withholding')).toHaveText('-¥10,210')
  await expect(page.locator('#pv-total-amount')).toHaveText('¥99,790')
})

test('見積書に切り替えると期限・源泉の欄が隠れ、タイトルが変わる', async ({ page }) => {
  await page.goto('/')
  await page.selectOption('#docType', 'quote')
  await expect(page.locator('.pv-title')).toHaveText('見積書')
  await expect(page.locator('#dueDateField')).toBeHidden()
  await expect(page.locator('#withholdingField')).toBeHidden()
})

test('入力エラーが表示され、CSV保存が拒否される', async ({ page }) => {
  await page.goto('/')
  await fillItem(page, 0, 'A', 'abc', '100')
  await expect(page.locator('#errors')).toContainText('数量')
  await page.click('#export-csv')
  await expect(page.locator('#status')).toContainText('入力エラー')
})

test('CSVがBOM付きUTF-8で日本語を含み、ファイル名が英数字のみ', async ({ page }) => {
  await page.goto('/')
  await page.fill('#number', 'INV-001')
  await fillItem(page, 0, 'ウェブサイト制作', '1', '50000')
  const dl = page.waitForEvent('download')
  await page.click('#export-csv')
  const download = await dl
  expect(download.suggestedFilename()).toMatch(/^invoice-\d{4}-\d{2}-\d{2}-INV-001\.csv$/)
  const buf = fs.readFileSync((await download.path())!)
  expect([buf[0], buf[1], buf[2]]).toEqual([0xef, 0xbb, 0xbf])
  const text = buf.toString('utf-8')
  expect(text).toContain('書類種別,書類番号,発行日,品名')
  expect(text).toContain('ウェブサイト制作')
  expect(text).not.toContain(String.fromCharCode(0xfffd))
})

test('履歴に保存して開き直せる', async ({ page }) => {
  await page.goto('/')
  await page.fill('#clientName', '保存テスト商事')
  await fillItem(page, 0, '品目', '1', '1000')
  await page.click('#save-doc')
  await expect(page.locator('#saved-list li')).toHaveCount(1)
  await page.click('#new-doc')
  await expect(page.locator('#clientName')).toHaveValue('')
  await page.click('#saved-list [data-action="open"]')
  await expect(page.locator('#clientName')).toHaveValue('保存テスト商事')
  await expect(page.locator('#pv-total-amount')).toHaveText('¥1,100')
})
