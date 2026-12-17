import { test, expect } from '@playwright/test'
import fs from 'node:fs'

test('日本語の見出し・ボタンが正しく表示され、初期値で試算される', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('h1')).toHaveText('ふるさと納税 上限額シミュレーター')
  await expect(page.getByText('登録不要')).toBeVisible()
  await expect(page.getByRole('button', { name: '上限額を試算する' })).toBeVisible()
  await expect(page.locator('#limit')).toHaveText('57,480円')
})

test('全角数字・カンマ付きでも試算できる', async ({ page }) => {
  await page.goto('/')
  await page.fill('#salaryYen', '５，０００，０００')
  await page.click('#sim-form button[type="submit"]')
  await expect(page.locator('#limit')).toHaveText('57,480円')
})

test('配偶者を追加すると上限額が下がる', async ({ page }) => {
  await page.goto('/')
  await page.check('#spouse')
  await page.click('#sim-form button[type="submit"]')
  const text = (await page.locator('#limit').textContent()) ?? ''
  expect(Number(text.replace(/[^0-9]/g, ''))).toBeLessThan(57480)
})

test('不正入力でエラーが表示され、結果は隠れる', async ({ page }) => {
  await page.goto('/')
  await page.fill('#salaryYen', 'abc')
  await page.click('#sim-form button[type="submit"]')
  await expect(page.locator('#errors')).toContainText('数字')
  await expect(page.locator('#summary')).toBeHidden()
  await page.fill('#salaryYen', '99999999')
  await page.click('#sim-form button[type="submit"]')
  await expect(page.locator('#errors')).toContainText('2,000万円以下')
})

test('寄附台帳: 追加→累計と残り枠→再読み込み後も復元→削除', async ({ page }) => {
  await page.goto('/')
  await page.fill('#d-date', '2026-12-10')
  await page.fill('#d-muni', '北海道テスト町')
  await page.fill('#d-amount', '３００００')
  await page.click('#donation-form button[type="submit"]')
  await expect(page.locator('#ledger-body tr')).toHaveCount(1)
  await expect(page.locator('#ledger-summary')).toContainText('30,000円')
  await expect(page.locator('#ledger-summary')).toContainText('27,480円')
  await page.reload()
  await expect(page.locator('#ledger-body tr')).toHaveCount(1)
  await expect(page.locator('#ledger-body')).toContainText('北海道テスト町')
  await page.click('#ledger-body button')
  await expect(page.locator('#ledger-body tr')).toHaveCount(0)
})

test('上限超過・ワンストップ6自治体の警告', async ({ page }) => {
  await page.goto('/')
  for (const name of ['A市', 'B市', 'C市', 'D市', 'E市', 'F市']) {
    await page.fill('#d-muni', name)
    await page.fill('#d-amount', '10000')
    await page.click('#donation-form button[type="submit"]')
  }
  await expect(page.locator('#ledger-warnings')).toContainText('超えています')
  await expect(page.locator('#ledger-warnings')).toContainText('5自治体')
})

test('CSVはBOM付きUTF-8で日本語を含み、数式インジェクションが無害化される', async ({ page }) => {
  await page.goto('/')
  await page.fill('#d-muni', '=cmd|calc')
  await page.fill('#d-amount', '10000')
  await page.click('#donation-form button[type="submit"]')
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#export-ledger-csv')])
  expect(dl.suggestedFilename()).toMatch(/^furusato-ledger-\d{4}-\d{2}-\d{2}\.csv$/)
  const buf = fs.readFileSync((await dl.path()) as string)
  expect([...buf.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf])
  const text = buf.toString('utf-8')
  expect(text).toContain('寄附日,自治体名')
  expect(text).toContain("'=cmd|calc")
  expect(text).not.toContain('\uFFFD')

  const [dl2] = await Promise.all([page.waitForEvent('download'), page.click('#export-result-csv')])
  const buf2 = fs.readFileSync((await dl2.path()) as string)
  expect([...buf2.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf])
  expect(buf2.toString('utf-8')).toContain('控除上限額の目安,57480')
})

test('JSONエクスポート→インポートの往復で入力と台帳が復元される', async ({ page }) => {
  await page.goto('/')
  await page.fill('#salaryYen', '7000000')
  await page.click('#sim-form button[type="submit"]')
  await page.fill('#d-muni', '大阪テスト市')
  await page.fill('#d-amount', '20000')
  await page.click('#donation-form button[type="submit"]')
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#export-json')])
  expect(dl.suggestedFilename()).toMatch(/^furusato-data-\d{4}-\d{2}-\d{2}\.json$/)
  const path = (await dl.path()) as string
  const json = fs.readFileSync(path, 'utf-8')
  expect(json).toContain('大阪テスト市')

  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await expect(page.locator('#ledger-body tr')).toHaveCount(0)
  await page.setInputFiles('#import-file', path)
  await expect(page.locator('#ledger-body')).toContainText('大阪テスト市')
  await expect(page.locator('#salaryYen')).toHaveValue('7000000')
})

test('不正なJSONのインポートはエラー表示で状態を壊さない', async ({ page }, testInfo) => {
  await page.goto('/')
  const bad = testInfo.outputPath('bad.json')
  fs.writeFileSync(bad, '{"input": {"salaryYen": "x"}}', 'utf-8')
  await page.setInputFiles('#import-file', bad)
  await expect(page.locator('#import-errors')).toContainText('不正')
  await expect(page.locator('#limit')).toHaveText('57,480円')
})
