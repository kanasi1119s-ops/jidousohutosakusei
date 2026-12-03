import { test, expect } from '@playwright/test'
import fs from 'node:fs'

test('日本語の見出し・ボタン文言が正しく表示される', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('h1')).toHaveText('ふるさと納税 上限額シミュレーター')
  await expect(page.getByRole('button', { name: '試算する' })).toBeVisible()
  await expect(page.getByText('登録不要').first()).toBeVisible()
  await expect(page.getByText('一般的な試算（目安）')).toBeVisible()
  await expect(page.locator('#deadline-card')).toContainText('期限')
})

test('年収を入力すると上限額の目安が表示される（全角数字も可）', async ({ page }) => {
  await page.goto('/')
  await page.fill('#salaryYen', '６，０００，０００')
  await page.click('button:has-text("試算する")')
  const text = await page.locator('#limit-value').innerText()
  const v = Number(text.replace(/[^\d]/g, ''))
  expect(v).toBeGreaterThan(60000)
  expect(v).toBeLessThan(100000)
  await expect(page.locator('#safe-value')).toContainText('余裕を見た目安')
})

test('不正な入力でエラーが表示される', async ({ page }) => {
  await page.goto('/')
  await page.fill('#salaryYen', 'abc')
  await page.click('button:has-text("試算する")')
  await expect(page.locator('#errors')).toContainText('数字で入力')
})

test('寄附を追加すると合計・残り枠・ワンストップ警告が更新される', async ({ page }) => {
  await page.goto('/')
  await page.fill('#salaryYen', '5000000')
  await page.click('button:has-text("試算する")')
  for (let i = 1; i <= 6; i++) {
    await page.fill('#d-date', '2026-12-01')
    await page.fill('#d-name', `テスト自治体${i}`)
    await page.fill('#d-amount', '10000')
    await page.click('#d-add')
  }
  await expect(page.locator('#donation-total')).toContainText('60,000円（6自治体）')
  await expect(page.locator('#summary')).toContainText('確定申告')
  await expect(page.locator('#donation-body tr')).toHaveCount(6)
  await expect(page.locator('#remaining')).toBeVisible()
})

test('寄附の入力検証', async ({ page }) => {
  await page.goto('/')
  await page.fill('#d-name', '')
  await page.fill('#d-amount', '0')
  await page.click('#d-add')
  await expect(page.locator('#d-errors')).toContainText('自治体名')
  await expect(page.locator('#d-errors')).toContainText('1円以上')
})

test('CSVがBOM付きUTF-8で日本語を含み、ファイル名は英数字', async ({ page }) => {
  await page.goto('/')
  await page.fill('#d-name', '北海道上士幌町')
  await page.fill('#d-amount', '15000')
  await page.click('#d-add')
  const dl = page.waitForEvent('download')
  await page.click('#export-csv')
  const download = await dl
  expect(download.suggestedFilename()).toMatch(/^furusato-donations-\d{4}-\d{2}-\d{2}\.csv$/)
  const buf = fs.readFileSync((await download.path())!)
  expect([buf[0], buf[1], buf[2]]).toEqual([0xef, 0xbb, 0xbf])
  const text = buf.toString('utf-8')
  expect(text).toContain('寄附日')
  expect(text).toContain('北海道上士幌町')
  expect(text).not.toContain(String.fromCharCode(0xfffd))
})

test('JSONバックアップの往復で復元できる', async ({ page }) => {
  await page.goto('/')
  await page.fill('#salaryYen', '7000000')
  await page.fill('#d-name', '往復テスト市')
  await page.fill('#d-amount', '20000')
  await page.click('#d-add')
  const dl = page.waitForEvent('download')
  await page.click('#export-json')
  const download = await dl
  expect(download.suggestedFilename()).toMatch(/^furusato-backup-\d{4}-\d{2}-\d{2}\.json$/)
  const path = (await download.path())!

  page.once('dialog', (d) => d.accept())
  await page.click('#clear-data')
  await expect(page.locator('#donation-body tr')).toHaveCount(0)
  await page.setInputFiles('#import-json', path)
  await expect(page.locator('#io-ok')).toContainText('読み込みました')
  await expect(page.locator('#donation-body')).toContainText('往復テスト市')
  await expect(page.locator('#salaryYen')).toHaveValue('7000000')
})

test('不正なファイルのインポートはエラー表示でデータを壊さない', async ({ page }, testInfo) => {
  await page.goto('/')
  await page.fill('#d-name', '残るべき市')
  await page.fill('#d-amount', '3000')
  await page.click('#d-add')
  const bad = testInfo.outputPath('bad.json')
  fs.writeFileSync(bad, '{"hello": 1}', 'utf-8')
  await page.setInputFiles('#import-json', bad)
  await expect(page.locator('#io-errors')).toContainText('バックアップファイルではありません')
  await expect(page.locator('#donation-body')).toContainText('残るべき市')
})

test('入力と寄附記録が再読み込み後も復元される', async ({ page }) => {
  await page.goto('/')
  await page.fill('#salaryYen', '4200000')
  await page.click('button:has-text("試算する")')
  await page.fill('#d-name', '保存確認町')
  await page.fill('#d-amount', '5000')
  await page.click('#d-add')
  await page.reload()
  await expect(page.locator('#salaryYen')).toHaveValue('4200000')
  await expect(page.locator('#donation-body')).toContainText('保存確認町')
})

test('XSS: 自治体名のHTMLはテキストとして表示される', async ({ page }) => {
  await page.goto('/')
  await page.fill('#d-name', '<img src=x onerror=window.__xss=1>')
  await page.fill('#d-amount', '1000')
  await page.click('#d-add')
  await expect(page.locator('#donation-body')).toContainText('<img src=x')
  expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined()
})

test('横スクロールが発生しない（レイアウト崩れ検知）', async ({ page }) => {
  await page.goto('/')
  await page.fill('#d-name', 'とても長い自治体名'.repeat(5))
  await page.fill('#d-amount', '1000')
  await page.click('#d-add')
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)
  expect(overflow).toBe(false)
})

test('オフラインでも再読み込み後に動作する', async ({ page, context }) => {
  await page.goto('/')
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await page.reload() // SW制御下に入れる
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await context.setOffline(true)
  await page.reload()
  await expect(page.locator('h1')).toHaveText('ふるさと納税 上限額シミュレーター')
  await page.fill('#salaryYen', '5000000')
  await page.click('button:has-text("試算する")')
  await expect(page.locator('#limit-value')).toBeVisible()
  await context.setOffline(false)
})
