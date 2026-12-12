import { test, expect } from '@playwright/test'
import fs from 'node:fs'

test('日本語の見出し・ボタン・免責が正しく表示される', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('h1')).toHaveText('NISA積立シミュレーター')
  await expect(page.getByText('登録不要')).toBeVisible()
  await expect(page.getByRole('button', { name: '試算する' })).toBeVisible()
  await expect(page.locator('.disclaimer')).toContainText('投資助言ではありません')
  await expect(page.locator('#summary')).toBeVisible()
})

test('入力すると年数分の行が表示される', async ({ page }) => {
  await page.goto('/')
  await page.fill('#years', '10')
  await page.fill('#annualReturnPct', '3')
  await page.click('button[type="submit"]')
  await expect(page.locator('#result-body tr')).toHaveCount(10)
  await expect(page.locator('#final')).toContainText('10年後の評価額の目安')
})

test('CSVはBOM付きUTF-8で日本語ヘッダーを含み、英数字のファイル名', async ({ page }) => {
  await page.goto('/')
  const p = page.waitForEvent('download')
  await page.click('#export-csv')
  const d = await p
  expect(d.suggestedFilename()).toMatch(/^nisa-simulation-\d{4}-\d{2}-\d{2}\.csv$/)
  const buf = fs.readFileSync((await d.path())!)
  expect([...buf.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf])
  expect(buf.toString('utf8')).toContain('年目,元本(円),評価額(円),運用益(円)')
})
