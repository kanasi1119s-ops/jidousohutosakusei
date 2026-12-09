import { test, expect } from '@playwright/test'
import fs from 'node:fs'

test('日本語の見出しと主要要素が正しく表示される', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('h1')).toHaveText('ふるさと納税 上限額ミニ管理')
  await expect(page.getByText('登録不要').first()).toBeVisible()
  await expect(page.getByRole('button', { name: '上限額を試算する' })).toBeVisible()
  await expect(page.locator('#limit-yen')).toContainText('控除上限額の目安')
})

test('年収を入力すると上限額が更新される（600万円・単身で約7.7万円）', async ({ page }) => {
  await page.goto('/')
  await page.fill('#salary', '6000000')
  await page.click('#limit-form button[type="submit"]')
  const text = await page.locator('#limit-yen').innerText()
  const n = Number(text.replace(/[^0-9]/g, ''))
  expect(n).toBeGreaterThanOrEqual(76000)
  expect(n).toBeLessThanOrEqual(78000)
})

test('全角数字・カンマ付きの入力も受け付ける', async ({ page }) => {
  await page.goto('/')
  await page.fill('#salary', '６，０００，０００')
  await page.click('#limit-form button[type="submit"]')
  await expect(page.locator('#limit-errors')).toHaveText('')
  await expect(page.locator('#limit-yen')).toContainText('円')
})

test('寄附を記録すると残り枠とワンストップ数が更新され、再読込後も復元される', async ({ page }) => {
  await page.goto('/')
  await page.fill('#salary', '6000000')
  await page.click('#limit-form button[type="submit"]')
  await page.fill('#dn-name', '北海道上士幌町')
  await page.fill('#dn-amount', '30000')
  await page.click('#dn-add')
  await expect(page.locator('#dn-body tr')).toHaveCount(1)
  await expect(page.locator('#dn-body')).toContainText('北海道上士幌町')
  await expect(page.locator('#summary')).toContainText('1 / 5')
  await page.reload()
  await expect(page.locator('#dn-body tr')).toHaveCount(1)
  await expect(page.locator('#dn-body')).toContainText('30,000円')
})

test('寄附の削除ができる', async ({ page }) => {
  await page.goto('/')
  await page.fill('#dn-name', 'テスト市')
  await page.fill('#dn-amount', '5000')
  await page.click('#dn-add')
  await page.getByRole('button', { name: '削除' }).click()
  await expect(page.locator('#dn-body tr')).toHaveCount(0)
})

test('CSVエクスポートがBOM付きUTF-8で日本語ヘッダーを含み、ファイル名は英数字', async ({ page }) => {
  await page.goto('/')
  await page.fill('#dn-name', '大阪府泉佐野市')
  await page.fill('#dn-amount', '10000')
  await page.click('#dn-add')
  const dl = page.waitForEvent('download')
  await page.click('#export-csv')
  const download = await dl
  expect(download.suggestedFilename()).toMatch(/^furusato-donations-\d{4}-\d{2}-\d{2}\.csv$/)
  const buf = fs.readFileSync((await download.path())!)
  expect([buf[0], buf[1], buf[2]]).toEqual([0xef, 0xbb, 0xbf])
  const text = buf.toString('utf-8')
  expect(text).toContain('寄附日,自治体名,寄附額(円),申請方法')
  expect(text).toContain('大阪府泉佐野市')
  expect(text).not.toContain('\uFFFD')
})

test('JSONのエクスポート→インポートで往復できる', async ({ page }) => {
  await page.goto('/')
  await page.fill('#dn-name', '京都市')
  await page.fill('#dn-amount', '12000')
  await page.click('#dn-add')
  const dl = page.waitForEvent('download')
  await page.click('#export-json')
  const path = (await (await dl).path())!
  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await expect(page.locator('#dn-body tr')).toHaveCount(0)
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('#import-json')])
  await chooser.setFiles(path)
  await expect(page.locator('#io-msg')).toContainText('インポートしました')
  await expect(page.locator('#dn-body')).toContainText('京都市')
})

test('スマホ幅(375px)で横スクロールが発生しない', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/')
  await page.fill('#dn-name', 'とても長い自治体名のテストデータ北海道虻田郡ニセコ町')
  await page.fill('#dn-amount', '100000000')
  await page.click('#dn-add')
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)
  expect(overflow).toBe(false)
})
