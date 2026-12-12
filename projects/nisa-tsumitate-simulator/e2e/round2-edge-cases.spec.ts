import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

// テスト名が日本語だと outputPath に非ASCII文字が入り、環境によってはファイル選択が失敗するため、
// 一時ファイルは英数字のみのパスに置く（本サイトの方針: ファイル名は英数字のみ）
const tmpFile = (name: string) => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'nisa-e2e-')), name)

test('全角数字・カンマ付き入力を受け付ける', async ({ page }) => {
  await page.goto('/')
  await page.fill('#monthlyTsumitateYen', '３０，０００')
  await page.fill('#years', '５')
  await page.click('button[type="submit"]')
  await expect(page.locator('#errors')).toHaveText('')
  await expect(page.locator('#result-body tr')).toHaveCount(5)
})

test('異常入力でエラー表示し、結果を隠す', async ({ page }) => {
  await page.goto('/')
  await page.fill('#years', '0')
  await page.fill('#monthlyGrowthYen', 'abc')
  await page.click('button[type="submit"]')
  await expect(page.locator('#errors')).toContainText('運用年数は1〜60')
  await expect(page.locator('#errors')).toContainText('成長投資枠の毎月積立額')
  await expect(page.locator('#summary')).toBeHidden()
})

test('枠超過の入力で警告が出る', async ({ page }) => {
  await page.goto('/')
  await page.fill('#monthlyTsumitateYen', '200000')
  await page.click('button[type="submit"]')
  await expect(page.locator('#warn')).toContainText('投資枠を超える分')
})

test('リロード後に入力が復元される', async ({ page }) => {
  await page.goto('/')
  await page.fill('#years', '12')
  await page.click('button[type="submit"]')
  await page.reload()
  await expect(page.locator('#years')).toHaveValue('12')
})

test('JSONエクスポート→インポートの往復', async ({ page }) => {
  await page.goto('/')
  await page.fill('#years', '7')
  await page.click('button[type="submit"]')
  const p = page.waitForEvent('download')
  await page.click('#export-json')
  const d = await p
  const file = tmpFile('nisa-settings.json')
  await d.saveAs(file)
  expect(JSON.parse(fs.readFileSync(file, 'utf8')).years).toBe(7)
  await page.fill('#years', '30')
  await page.setInputFiles('#import-file', file)
  await expect(page.locator('#years')).toHaveValue('7')
})

test('不正なJSONのインポートはエラー表示', async ({ page }) => {
  await page.goto('/')
  const file = tmpFile('bad.json')
  fs.writeFileSync(file, '{"years":"x"}')
  await page.setInputFiles('#import-file', file)
  await expect(page.locator('#errors')).toContainText('形式が不正')
})

test('横スクロールが発生しない', async ({ page }) => {
  await page.goto('/')
  const h = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)
  expect(h).toBe(false)
})

test('オフラインでもコア機能が動作する', async ({ page, context }) => {
  await page.goto('/')
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, { timeout: 10000 })
  await context.setOffline(true)
  await page.reload()
  await expect(page.locator('h1')).toHaveText('NISA積立シミュレーター')
  await page.fill('#years', '3')
  await page.click('button[type="submit"]')
  await expect(page.locator('#result-body tr')).toHaveCount(3)
  await context.setOffline(false)
})
