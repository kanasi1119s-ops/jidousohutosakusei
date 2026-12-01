import { test, expect, type Page } from '@playwright/test'
import fs from 'node:fs'

const YEAR = new Date().getFullYear()

async function addDonation(page: Page, municipality: string, amount: string, method = 'onestop') {
  await page.fill('#d-date', `${YEAR}-06-15`)
  await page.fill('#d-municipality', municipality)
  await page.fill('#d-amount', amount)
  await page.selectOption('#d-method', method)
  await page.click('#add-donation')
}

test('日本語の見出しと上限額が正しく表示される', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('h1')).toHaveText('ふるさと納税 控除上限プランナー')
  await expect(page.getByText('登録不要')).toBeVisible()
  await expect(page.locator('#limit-panel')).toBeVisible()
  await expect(page.locator('#limit-yen')).toHaveText('61,029円')
})

test('正確モードで所得割額から上限額を計算できる', async ({ page }) => {
  await page.goto('/')
  await page.check('input[name="mode"][value="exact"]')
  await page.fill('#residentIncomeTaxYen', '235500')
  await page.selectOption('#incomeTaxRatePercent', '10')
  await page.click('button:has-text("上限額を試算する")')
  await expect(page.locator('#limit-yen')).toHaveText('61,029円')
  await expect(page.locator('#limit-detail')).not.toContainText('概算')
})

test('寄附を記録すると残り枠が更新され、削除もできる', async ({ page }) => {
  await page.goto('/')
  await addDonation(page, '北海道札幌市', '20000')
  await expect(page.locator('#donation-body tr')).toHaveCount(1)
  await expect(page.locator('#donation-summary')).toContainText('寄附合計: 20,000円')
  await expect(page.locator('#donation-summary')).toContainText('残り: 41,029円')
  await page.click('.delete-donation')
  await expect(page.locator('#donation-body tr')).toHaveCount(0)
})

test('ワンストップ特例が6自治体になると警告が出る', async ({ page }) => {
  await page.goto('/')
  for (let i = 1; i <= 6; i++) await addDonation(page, `テスト市${i}`, '1000')
  await expect(page.locator('#donation-summary .warn')).toContainText('6自治体')
})

test('上限を超えると超過が表示される', async ({ page }) => {
  await page.goto('/')
  await addDonation(page, '超過市', '70000')
  await expect(page.locator('#donation-summary')).toContainText('超過')
})

test('CSVエクスポートがBOM付きUTF-8で日本語ヘッダーを含む', async ({ page }) => {
  await page.goto('/')
  await addDonation(page, '北海道札幌市', '10000')
  const downloadPromise = page.waitForEvent('download')
  await page.click('#export-csv')
  const download = await downloadPromise
  expect(download.suggestedFilename()).toMatch(/^furusato-donations-\d{4}-\d{2}-\d{2}\.csv$/)
  const buf = fs.readFileSync((await download.path())!)
  expect([buf[0], buf[1], buf[2]]).toEqual([0xef, 0xbb, 0xbf])
  const text = buf.toString('utf-8')
  expect(text).toContain('寄附日,自治体名,寄附金額(円),申請方法')
  expect(text).toContain('北海道札幌市')
  expect(text).not.toContain(String.fromCharCode(0xfffd))
})

test('データのエクスポート/インポートを往復できる', async ({ page }) => {
  await page.goto('/')
  await addDonation(page, '往復町', '12345')
  const downloadPromise = page.waitForEvent('download')
  await page.click('#export-json')
  const jsonPath = await (await downloadPromise).path()

  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await expect(page.locator('#donation-body tr')).toHaveCount(0)

  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('#import-json')])
  await chooser.setFiles(jsonPath!)
  await expect(page.locator('#donation-body tr')).toHaveCount(1)
  await expect(page.locator('#donation-body')).toContainText('往復町')
})
