import { test, expect } from '@playwright/test'
import fs from 'node:fs'

test('日本語の見出しとフォームが正しく表示される', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('h1')).toHaveText('ふるさと納税上限額シミュレーター')
  await expect(page.getByText('登録不要').first()).toBeVisible()
  await expect(page.getByRole('button', { name: '試算する' })).toBeVisible()
})

test('年収500万円・独身で61,000円と表示される', async ({ page }) => {
  await page.goto('/')
  await page.fill('#salaryYen', '5,000,000')
  await page.fill('#socialInsuranceYen', '')
  await page.click('button[type="submit"]')
  await expect(page.locator('#limit')).toHaveText('61,000円')
  await expect(page.locator('#ref-body tr')).toHaveCount(9)
})

test('全角・万表記の入力を受け付ける', async ({ page }) => {
  await page.goto('/')
  await page.fill('#salaryYen', '３００万')
  await page.click('button[type="submit"]')
  await expect(page.locator('#limit')).toHaveText('28,000円')
})

test('異常な入力でエラーメッセージが表示され結果が隠れる', async ({ page }) => {
  await page.goto('/')
  await page.fill('#salaryYen', 'あいう')
  await page.click('button[type="submit"]')
  await expect(page.locator('#errors')).toContainText('給与収入')
  await expect(page.locator('#summary')).toBeHidden()
})

test('上限超過の寄附済み額で警告が出る', async ({ page }) => {
  await page.goto('/')
  await page.fill('#salaryYen', '500万')
  await page.fill('#donatedYen', '10万')
  await page.click('button[type="submit"]')
  await expect(page.locator('#warning')).toContainText('超えています')
})

test('CSVはBOM付きUTF-8で英数字ファイル名', async ({ page }) => {
  await page.goto('/')
  await page.click('button[type="submit"]')
  const dl = page.waitForEvent('download')
  await page.click('#export-csv')
  const download = await dl
  expect(download.suggestedFilename()).toMatch(/^furusato-limit-\d{4}-\d{2}-\d{2}\.csv$/)
  const buf = fs.readFileSync((await download.path())!)
  expect([buf[0], buf[1], buf[2]]).toEqual([0xef, 0xbb, 0xbf])
  expect(buf.toString('utf-8')).toContain('控除上限額の目安')
})

test('設定のエクスポート/インポート往復と再読み込み後の復元', async ({ page }) => {
  await page.goto('/')
  await page.fill('#salaryYen', '700万')
  await page.click('button[type="submit"]')
  const dl = page.waitForEvent('download')
  await page.click('#export-json')
  const jsonPath = (await (await dl).path())!
  expect(fs.readFileSync(jsonPath, 'utf-8')).toContain('7000000')

  await page.reload()
  await expect(page.locator('#salaryYen')).toHaveValue('7000000')

  await page.fill('#salaryYen', '1')
  await page.setInputFiles('#import-file', jsonPath)
  await expect(page.locator('#salaryYen')).toHaveValue('7000000')
  await expect(page.locator('#limit')).toHaveText('108,000円')
})

test('不正なJSONのインポートはエラー表示', async ({ page }) => {
  await page.goto('/')
  await page.setInputFiles('#import-file', { name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{oops') })
  await expect(page.locator('#errors')).not.toBeEmpty()
})

test('外部ネットワークへの通信が発生しない', async ({ page }) => {
  const external: string[] = []
  page.on('request', (r) => {
    const u = new URL(r.url())
    if (u.hostname !== '127.0.0.1') external.push(r.url())
  })
  await page.goto('/')
  await page.click('button[type="submit"]')
  expect(external).toEqual([])
})

test('スマホ幅でも横スクロールしない', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await page.goto('/')
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)
  expect(overflow).toBe(false)
})
