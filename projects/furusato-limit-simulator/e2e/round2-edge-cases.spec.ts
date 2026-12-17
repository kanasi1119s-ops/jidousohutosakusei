import { test, expect } from '@playwright/test'
import fs from 'node:fs'

test('台帳に負の寄附額を含むJSONはインポートを拒否する（Round2で発見した不具合の回帰）', async ({ page }, testInfo) => {
  await page.goto('/')
  const bad = testInfo.outputPath('neg.json')
  const data = {
    version: 1,
    input: { salaryYen: 5000000, socialInsuranceYen: null, spouse: false, generalDependents: 0, specificDependents: 0, elderlyDependents: 0, otherDeductionYen: 0, residentTaxCreditYen: 0 },
    ledger: [{ id: 'a', date: '2026-12-01', municipality: 'テスト市', amountYen: -50000, method: 'onestop', documentsDone: false }],
  }
  fs.writeFileSync(bad, JSON.stringify(data), 'utf-8')
  await page.setInputFiles('#import-file', bad)
  await expect(page.locator('#import-errors')).toContainText('不正なデータ')
  await expect(page.locator('#ledger-body tr')).toHaveCount(0)
})

test('小数・指数表記・巨大数・空欄はエラーになりクラッシュしない', async ({ page }) => {
  await page.goto('/')
  for (const v of ['5000000.5', '1e7', '99999999999999999999999', '']) {
    await page.fill('#salaryYen', v)
    await page.click('#sim-form button[type="submit"]')
    await expect(page.locator('#errors')).not.toHaveText('')
    await expect(page.locator('#summary')).toBeHidden()
  }
})

test('日付未入力・自治体未入力・寄附額が2,000円以下は台帳に追加されない', async ({ page }) => {
  await page.goto('/')
  await page.fill('#d-date', '')
  await page.fill('#d-muni', '')
  await page.fill('#d-amount', '2000')
  await page.click('#donation-form button[type="submit"]')
  await expect(page.locator('#donation-errors')).toContainText('自治体名')
  await expect(page.locator('#ledger-body tr')).toHaveCount(0)
})

test('CSV特殊文字（カンマ・引用符）を含む自治体名がRFC4180形式で出力される', async ({ page }) => {
  await page.goto('/')
  await page.fill('#d-muni', 'A,"B"市')
  await page.fill('#d-amount', '10000')
  await page.click('#donation-form button[type="submit"]')
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#export-ledger-csv')])
  const text = fs.readFileSync((await dl.path()) as string, 'utf-8')
  expect(text).toContain('"A,""B""市"')
})

test('スクリーンショット用: 画面が極端に崩れていない（主要要素が可視）', async ({ page }) => {
  await page.goto('/')
  for (const sel of ['#sim-form', '#summary', '#ledger-section', '.disclaimer']) {
    await expect(page.locator(sel)).toBeVisible()
  }
})
