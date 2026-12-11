import { test, expect, type Page } from '@playwright/test'
import fs from 'node:fs'

async function addDonation(page: Page, date: string, name: string, amount: string, oneStop = false) {
  await page.fill('#d-date', date)
  await page.fill('#d-name', name)
  await page.fill('#d-amount', amount)
  if (oneStop) await page.check('#d-onestop')
  await page.click('#add-btn')
}

test('日本語の見出し・ボタン文言が正しく表示される', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('h1')).toHaveText('ふるさと納税 上限額・寄付記録')
  await expect(page.getByText('登録不要・オフラインでも使えます')).toBeVisible()
  await expect(page.locator('#add-btn')).toHaveText('寄付を追加')
  await expect(page.locator('#export-csv')).toHaveText('寄付記録をCSVで保存')
})

test('年収から上限額の目安が表示される（全角数字も可）', async ({ page }) => {
  await page.goto('/')
  await page.fill('#salary', '５，０００，０００')
  await expect(page.locator('#limit-value')).toContainText('円')
  const text = await page.locator('#limit-value').innerText()
  const n = Number(text.replace(/[^\d]/g, ''))
  expect(n).toBeGreaterThan(40000)
  expect(n).toBeLessThan(80000)
})

test('所得割額モードで計算式どおりの金額になる', async ({ page }) => {
  await page.goto('/')
  await page.check('#mode-direct')
  await page.fill('#direct-tax', '250000')
  await page.selectOption('#direct-rate', '0.1')
  const expected = Math.floor(50000 / (0.9 - 0.1021) + 2000)
  await expect(page.locator('#limit-value')).toHaveText(`${expected.toLocaleString('ja-JP')}円`)
})

test('寄付を追加すると合計・残り枠・超過警告が更新され、リロード後も残る', async ({ page }) => {
  await page.goto('/')
  await page.check('#mode-direct')
  await page.fill('#direct-tax', '250000')
  await page.selectOption('#direct-rate', '0.1')
  await addDonation(page, '2026-11-03', '北海道 札幌市', '30000')
  await expect(page.locator('#total')).toHaveText('30,000円')
  await expect(page.locator('#donation-rows')).toContainText('北海道 札幌市')
  await expect(page.locator('#over-warn')).toHaveCount(0)
  await addDonation(page, '2026-12-01', '福岡県 福岡市', '100000')
  await expect(page.locator('#over-warn')).toContainText('超えています')
  await page.reload()
  await expect(page.locator('#total')).toHaveText('130,000円')
  await expect(page.locator('#donation-rows')).toContainText('福岡県 福岡市')
})

test('不正な入力はエラー表示になり追加されない', async ({ page }) => {
  await page.goto('/')
  await addDonation(page, '2026-02-30', 'A市', '5000')
  await expect(page.locator('#form-error')).toContainText('日付')
  await addDonation(page, '2026-02-10', 'A市', '500')
  await expect(page.locator('#form-error')).toContainText('1,000円以上')
  await expect(page.locator('#total')).toHaveText('0円')
})

test('ワンストップ特例は6自治体で警告が出る', async ({ page }) => {
  await page.goto('/')
  for (const [i, n] of ['A', 'B', 'C', 'D', 'E', 'F'].entries()) {
    await addDonation(page, `2026-01-0${i + 1}`, `${n}市`, '10000', true)
  }
  await expect(page.locator('#onestop-warn')).toContainText('確定申告が必要')
})

test('削除できる', async ({ page }) => {
  await page.goto('/')
  await addDonation(page, '2026-05-05', '削除テスト市', '10000')
  await expect(page.locator('#donation-rows')).toContainText('削除テスト市')
  await page.click('#donation-rows button.danger')
  await expect(page.locator('#total')).toHaveText('0円')
})

test('CSVエクスポートはBOM付きUTF-8・英数字ファイル名で、読み込みで往復できる', async ({ page }) => {
  await page.goto('/')
  await addDonation(page, '2026-04-01', '"引用,符"市 日本語', '12345', true)

  const dl = page.waitForEvent('download')
  await page.click('#export-csv')
  const download = await dl
  expect(download.suggestedFilename()).toMatch(/^furusato-donations-\d{4}-\d{2}-\d{2}\.csv$/)
  const path = (await download.path())!
  const buf = fs.readFileSync(path)
  expect([buf[0], buf[1], buf[2]]).toEqual([0xef, 0xbb, 0xbf])
  const text = buf.toString('utf-8')
  expect(text).toContain('日付,自治体名,寄附金額(円),ワンストップ特例')
  expect(text).not.toContain(String.fromCharCode(0xfffd))

  await page.click('#donation-rows button.danger')
  await expect(page.locator('#total')).toHaveText('0円')
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('#import-csv')])
  await chooser.setFiles(path)
  await expect(page.locator('#total')).toHaveText('12,345円')
  await expect(page.locator('#donation-rows')).toContainText('"引用,符"市 日本語')
})

test('壊れたCSVは読み込まずエラーメッセージを表示する', async ({ page }, testInfo) => {
  await page.goto('/')
  const bad = testInfo.outputPath('bad.csv')
  fs.writeFileSync(bad, 'x,y\n1,2\n', 'utf-8')
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('#import-csv')])
  await chooser.setFiles(bad)
  await expect(page.locator('#io-message')).toContainText('読み込めませんでした')
})

test('JSONバックアップを往復できる', async ({ page }) => {
  await page.goto('/')
  await page.fill('#salary', '4000000')
  await addDonation(page, '2026-06-06', 'バックアップ市', '20000')
  const dl = page.waitForEvent('download')
  await page.click('#export-json')
  const download = await dl
  expect(download.suggestedFilename()).toMatch(/^furusato-backup-\d{4}-\d{2}-\d{2}\.json$/)
  const path = (await download.path())!

  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await expect(page.locator('#total')).toHaveText('0円')
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('#import-json')])
  await chooser.setFiles(path)
  await expect(page.locator('#salary')).toHaveValue('4000000')
  await expect(page.locator('#total')).toHaveText('20,000円')
})

test('スマホ幅(375px)・PC幅(1280px)で横スクロールが発生しない', async ({ page }) => {
  for (const width of [375, 1280]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/')
    await addDonation(page, '2026-01-01', '長い自治体名のテスト長い自治体名のテスト長い自治体名のテスト', '10000')
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    )
    expect(overflow, `width=${width}`).toBe(false)
    await page.evaluate(() => localStorage.clear())
  }
})

test('外部へのネットワークリクエストが発生しない', async ({ page, baseURL }) => {
  const external: string[] = []
  page.on('request', (r) => {
    if (!r.url().startsWith(baseURL!) && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) external.push(r.url())
  })
  await page.goto('/')
  await page.fill('#salary', '5000000')
  await addDonation(page, '2026-01-01', 'A市', '10000')
  expect(external).toEqual([])
})

test('オフライン（ネットワーク切断）でもコア機能が動作する', async ({ page, context }) => {
  await page.goto('/')
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, { timeout: 10000 })
  await context.setOffline(true)
  await page.reload()
  await expect(page.locator('h1')).toHaveText('ふるさと納税 上限額・寄付記録')
  await page.fill('#salary', '6000000')
  await expect(page.locator('#limit-value')).toContainText('円')
  await addDonation(page, '2026-07-07', 'オフライン市', '15000')
  await expect(page.locator('#total')).toHaveText('15,000円')
  await context.setOffline(false)
})

test('[Round2] 数値欄に文字を入れると警告が出る', async ({ page }) => {
  await page.goto('/')
  await page.fill('#salary', '5000000')
  await page.fill('#dependents', 'abc')
  await expect(page.locator('#input-error')).toContainText('扶養親族')
  await page.fill('#dependents', '1')
  await expect(page.locator('#input-error')).toHaveCount(0)
})

test('[Round2] 同じCSVを2回読み込んでも二重登録されない', async ({ page }) => {
  await page.goto('/')
  await addDonation(page, '2026-04-01', '再読込市', '10000')
  const dl = page.waitForEvent('download')
  await page.click('#export-csv')
  const path = (await (await dl).path())!
  const [c] = await Promise.all([page.waitForEvent('filechooser'), page.click('#import-csv')])
  await c.setFiles(path)
  await expect(page.locator('#io-message')).toContainText('0件')
  await expect(page.locator('#total')).toHaveText('10,000円')
})
