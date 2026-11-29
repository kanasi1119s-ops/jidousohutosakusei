import { test, expect } from '@playwright/test'
import fs from 'node:fs'

test('日本語の見出しと初期結果が表示される', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('h1')).toHaveText('消費税 申告方式かんたん比較')
  await expect(page.getByText('登録不要').first()).toBeVisible()
  await expect(page.getByRole('button', { name: '比較する' })).toBeVisible()
  await expect(page.locator('#result-body tr')).toHaveCount(5)
  await expect(page.locator('#recommend')).toContainText('3割特例')
})

test('全角数字・カンマで入力でき、年分を変えると推奨が変わる', async ({ page }) => {
  await page.goto('/')
  await page.fill('.s-amount', '５，５００，０００')
  await page.selectOption('#year', '2026')
  await page.click('button[type="submit"]')
  await expect(page.locator('#recommend')).toContainText('2割特例')
  await page.selectOption('#year', '2029')
  await page.click('button[type="submit"]')
  await expect(page.locator('#recommend')).toContainText('簡易課税')
})

test('異常入力でエラーが表示される', async ({ page }) => {
  await page.goto('/')
  await page.fill('#purchase10Yen', 'あいう')
  await page.click('button[type="submit"]')
  await expect(page.locator('#errors')).toContainText('0以上')
})

test('CSVがBOM付きUTF-8で日本語ヘッダーを含む', async ({ page }) => {
  await page.goto('/')
  const dl = page.waitForEvent('download')
  await page.click('#export-csv')
  const download = await dl
  expect(download.suggestedFilename()).toMatch(/^consumption-tax-compare-\d{4}-\d{2}-\d{2}\.csv$/)
  const buf = fs.readFileSync((await download.path())!)
  expect([buf[0], buf[1], buf[2]]).toEqual([0xef, 0xbb, 0xbf])
  expect(buf.toString('utf-8')).toContain('納付(還付)額合計(円)')
})

test('設定のエクスポート→インポートを往復できる', async ({ page }) => {
  await page.goto('/')
  await page.fill('#baseTaxableSalesYen', '7777777')
  const dl = page.waitForEvent('download')
  await page.click('#export-json')
  const path = await (await dl).path()
  await page.reload()
  await page.fill('#baseTaxableSalesYen', '1')
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('#import-json')])
  await chooser.setFiles(path!)
  await expect(page.locator('#baseTaxableSalesYen')).toHaveValue('7777777')
})

test('不正なJSONのインポートはエラー表示で壊れない', async ({ page }, testInfo) => {
  await page.goto('/')
  const bad = testInfo.outputPath('bad.json')
  fs.mkdirSync(testInfo.outputDir, { recursive: true })
  fs.writeFileSync(bad, '{"year":"x"}')
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('#import-json')])
  await chooser.setFiles(bad)
  await expect(page.locator('#errors')).toContainText('不正')
})

test('売上行の追加・削除と再読み込み後の復元', async ({ page }) => {
  await page.goto('/')
  await page.click('#add-sales')
  await expect(page.locator('.sales-row')).toHaveCount(2)
  await page.locator('.s-amount').nth(1).fill('1000000')
  await page.click('button[type="submit"]')
  await page.reload()
  await expect(page.locator('.sales-row')).toHaveCount(2)
  await page.locator('.s-del').first().click()
  await expect(page.locator('.sales-row')).toHaveCount(1)
})

test('スマホ幅(375px)で横スクロールが発生しない', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/')
  await page.click('#add-sales')
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)
  expect(overflow).toBe(false)
})
