import { test, expect, type Page } from '@playwright/test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

// テスト名が日本語だと outputPath に日本語が入り、ブラウザへのファイル受け渡しに失敗する環境があるため、英数字のみの一時ディレクトリを使う
function asciiTmp(name: string): string {
  return path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'invgen-')), name)
}

async function fillValid(page: Page) {
  await page.fill('#issuerName', '山田デザイン事務所')
  await page.fill('#issuerReg', 'Ｔ１２３４５６７８９０１２３')
  await page.fill('#clientName', '株式会社サンプル')
  await page.fill('#invoiceNumber', '2026-001')
  await page.fill('#item-desc-0', 'ロゴ制作')
  await page.fill('#item-qty-0', '2')
  await page.fill('#item-price-0', '１０，０００')
}

test('日本語の見出しとプレビューが正しく表示される', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('h1')).toHaveText('インボイス対応 請求書ジェネレーター')
  await expect(page.getByText('登録不要')).toBeVisible()
  await expect(page.locator('#preview h2')).toHaveText('請求書')
  await expect(page.locator('#add-item')).toHaveText('＋ 明細を追加')
})

test('入力に応じて税率別の合計がリアルタイムに計算される', async ({ page }) => {
  await page.goto('/')
  await fillValid(page)
  await expect(page.locator('#doc-total')).toContainText('¥22,000')
  await expect(page.locator('#doc-reg')).toHaveText('登録番号: T1234567890123')
  await page.click('#add-item')
  await page.fill('#item-desc-1', 'お菓子')
  await page.fill('#item-qty-1', '1')
  await page.fill('#item-price-1', '540')
  await page.selectOption('#item-rate-1', '8')
  await expect(page.locator('#doc-summary tbody tr')).toHaveCount(3)
  await expect(page.locator('#doc-total')).toContainText('¥22,583')
})

test('必須項目が足りないとエラーが表示され保存されない', async ({ page }) => {
  await page.goto('/')
  await page.click('#save')
  await expect(page.locator('#errors')).toContainText('発行者名を入力してください')
  await page.fill('#issuerName', 'A')
  await page.fill('#issuerReg', 'T123')
  await page.click('#save')
  await expect(page.locator('#errors')).toContainText('登録番号')
})

test('保存して再読み込みしても復元される', async ({ page }) => {
  await page.goto('/')
  await fillValid(page)
  await page.click('#save')
  await expect(page.locator('#status')).toContainText('保存しました')
  await page.reload()
  await expect(page.locator('#issuerName')).toHaveValue('山田デザイン事務所')
  await expect(page.locator('#saved-list li .meta')).toContainText('2026-001')
  await page.click('#saved-list .open')
  await expect(page.locator('#clientName')).toHaveValue('株式会社サンプル')
  await expect(page.locator('#doc-total')).toContainText('¥22,000')
})

test('CSVはBOM付きUTF-8でダウンロード名は英数字のみ', async ({ page }) => {
  await page.goto('/')
  await fillValid(page)
  const dl = page.waitForEvent('download')
  await page.click('#export-csv')
  const download = await dl
  expect(download.suggestedFilename()).toMatch(/^invoice-2026-001-\d{4}-\d{2}-\d{2}\.csv$/)
  const buf = fs.readFileSync((await download.path())!)
  expect([buf[0], buf[1], buf[2]]).toEqual([0xef, 0xbb, 0xbf])
  expect(buf.toString('utf-8')).toContain('品名,数量')
})

test('バックアップ(JSON)のエクスポート→インポートの往復', async ({ page }) => {
  await page.goto('/')
  await fillValid(page)
  await page.click('#save')
  const dl = page.waitForEvent('download')
  await page.click('#export-json')
  const download = await dl
  expect(download.suggestedFilename()).toMatch(/^invoice-generator-backup-\d{4}-\d{2}-\d{2}\.json$/)
  const p = asciiTmp('backup.json')
  await download.saveAs(p)
  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await expect(page.locator('#saved-list li .meta')).toContainText('まだ保存')
  await page.setInputFiles('#import-json', p)
  await expect(page.locator('#status')).toContainText('1件')
  await expect(page.locator('#saved-list li .meta')).toContainText('株式会社サンプル')
})

test('不正なバックアップファイルはエラー表示になる', async ({ page }) => {
  await page.goto('/')
  const p = asciiTmp('bad.json')
  fs.writeFileSync(p, '{"hello":1}', 'utf-8')
  await page.setInputFiles('#import-json', p)
  await expect(page.locator('#errors')).toContainText('形式が不正')
})
