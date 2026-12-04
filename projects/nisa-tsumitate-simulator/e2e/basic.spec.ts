import { test, expect } from '@playwright/test'
import fs from 'node:fs'

test('日本語の見出し・ボタン文言が正しく表示される', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('h1')).toHaveText('新NISA積立シミュレーター')
  await expect(page.getByText('登録不要').first()).toBeVisible()
  await expect(page.getByRole('button', { name: '試算する' })).toBeVisible()
  await expect(page.locator('#summary')).toBeVisible()
  await expect(page.locator('#result-body tr')).toHaveCount(20)
})

test('全角数字で入力しても試算できる', async ({ page }) => {
  await page.goto('/')
  await page.fill('#monthlyYen', '５０，０００')
  await page.fill('#years', '１０')
  await page.click('button[type="submit"]')
  await expect(page.locator('#headline')).toContainText('10年後の評価額')
  await expect(page.locator('#result-body tr')).toHaveCount(10)
})

test('年間枠超過の警告が出る', async ({ page }) => {
  await page.goto('/')
  await page.fill('#monthlyYen', '400000')
  await page.click('button[type="submit"]')
  await expect(page.locator('#limits')).toContainText('年間枠を超えています')
})

test('異常入力でエラー表示し結果を隠す', async ({ page }) => {
  await page.goto('/')
  await page.fill('#years', '0')
  await page.click('button[type="submit"]')
  await expect(page.locator('#errors')).toContainText('1〜60')
  await expect(page.locator('#summary')).toBeHidden()
  await page.fill('#monthlyYen', 'あいう')
  await page.click('button[type="submit"]')
  await expect(page.locator('#errors')).toContainText('数値')
})

test('目標からの逆算', async ({ page }) => {
  await page.goto('/')
  await page.fill('#targetYen', '10000000')
  await page.click('#reverse-btn')
  await expect(page.locator('#reverse-out')).toContainText('毎月 約')
})

test('CSVがBOM付きUTF-8・英数字ファイル名', async ({ page }) => {
  await page.goto('/')
  const dl = page.waitForEvent('download')
  await page.click('#export-csv')
  const d = await dl
  expect(d.suggestedFilename()).toMatch(/^nisa-simulation-\d{4}-\d{2}-\d{2}\.csv$/)
  const buf = fs.readFileSync((await d.path())!)
  expect([buf[0], buf[1], buf[2]]).toEqual([0xef, 0xbb, 0xbf])
  expect(buf.toString('utf-8')).toContain('累計元本')
})

test('設定のエクスポート/インポート往復と再読み込み後の復元', async ({ page }) => {
  await page.goto('/')
  await page.fill('#monthlyYen', '12345')
  await page.click('button[type="submit"]')
  const dl = page.waitForEvent('download')
  await page.click('#export-json')
  const path = await (await dl).path()
  await page.reload()
  await expect(page.locator('#monthlyYen')).toHaveValue('12345')
  await page.fill('#monthlyYen', '1')
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('#import-json')])
  await fc.setFiles(path!)
  await expect(page.locator('#monthlyYen')).toHaveValue('12345')
})

test('不正なJSONインポートでエラー表示', async ({ page }) => {
  await page.goto('/')
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('#import-json')])
  await fc.setFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{"a":1}') })
  await expect(page.locator('#errors')).toContainText('形式が不正')
})

test('スマホ幅375pxで横スクロールなし', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/')
  const over = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)
  expect(over).toBe(false)
})

test('外部通信が発生しない', async ({ page }) => {
  const external: string[] = []
  page.on('request', (r) => {
    if (!r.url().startsWith('http://127.0.0.1:4173') && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) external.push(r.url())
  })
  await page.goto('/')
  await page.click('button[type="submit"]')
  expect(external).toEqual([])
})
