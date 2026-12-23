import { test, expect } from '@playwright/test'

test('日本語の見出しとフォームが正しく表示される', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('h1')).toHaveText('年収の壁シミュレーター')
  await expect(page.getByText('登録不要')).toBeVisible()
  await expect(page.locator('#summary')).toBeVisible()
})

test('入力すると試算結果が更新される', async ({ page }) => {
  await page.goto('/')
  await page.fill('#hourlyWageYen', '1500')
  await page.fill('#hoursPerWeek', '25')
  await page.fill('#weeksPerMonth', '4.345')
  await page.fill('#otherAnnualIncomeYen', '0')
  await page.click('button[type="submit"]')

  await expect(page.locator('#annual-income')).toContainText('想定年収')
  await expect(page.locator('#result-body tr')).toHaveCount(6)
})

test('異常な入力（負の週労働時間）でエラーメッセージが表示される', async ({ page }) => {
  await page.goto('/')
  await page.fill('#hoursPerWeek', '-5')
  await page.click('button[type="submit"]')
  await expect(page.locator('#errors')).toContainText('0以上')
})

test('CSVエクスポートがBOM付きUTF-8で日本語ヘッダーを含む', async ({ page }) => {
  await page.goto('/')
  await page.click('button[type="submit"]')

  const downloadPromise = page.waitForEvent('download')
  await page.click('#export-csv')
  const download = await downloadPromise

  expect(download.suggestedFilename()).toMatch(/^income-wall-simulation-\d{4}-\d{2}-\d{2}\.csv$/)

  const csvPath = await download.path()
  const fs = await import('node:fs')
  const buf = fs.readFileSync(csvPath!)
  expect(buf[0]).toBe(0xef)
  expect(buf[1]).toBe(0xbb)
  expect(buf[2]).toBe(0xbf)
  const text = buf.toString('utf-8')
  expect(text).toContain('しきい値名')
})

test('設定のエクスポート/インポートを往復できる', async ({ page }) => {
  await page.goto('/')
  await page.fill('#hourlyWageYen', '1300')
  await page.click('button[type="submit"]')

  const downloadPromise = page.waitForEvent('download')
  await page.click('#export-json')
  const download = await downloadPromise
  const jsonPath = await download.path()

  await page.reload()
  await page.fill('#hourlyWageYen', '999')

  const [fileChooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.click('#import-json'),
  ])
  await fileChooser.setFiles(jsonPath!)

  await expect(page.locator('#hourlyWageYen')).toHaveValue('1300')
})

test('スマホ幅(375px)で横スクロールが発生しない', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/')
  const hasHorizontalScroll = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
  )
  expect(hasHorizontalScroll).toBe(false)
})

test('令和8年度改正: 178万円の壁と週20時間の判定が日本語で表示される', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('#result-body')).toContainText('178万円の壁')
  await expect(page.locator('#result-body')).toContainText('要確認')
  await expect(page.locator('#hours-note')).toContainText('週20時間以上')
})

test('2026年分の金額と対象年、106万円撤廃の案内が表示される', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-23T12:00:00+09:00'))
  await page.goto('/')
  for (const label of ['119万円の壁', '136万円の壁', '169万円の壁', '207万円の壁']) {
    await expect(page.locator('#result-body')).toContainText(label)
  }
  await expect(page.locator('#result-body')).not.toContainText('106万円の壁')
  await expect(page.locator('.subtitle').last()).toContainText('対象: 2026年（令和8年）')
  await expect(page.locator('#hours-note')).toContainText('撤廃されました')
})

test('週の労働時間が空欄なら0扱いせずエラーになる', async ({ page }) => {
  await page.goto('/')
  await page.fill('#hoursPerWeek', '')
  await page.click('button[type="submit"]')
  await expect(page.locator('#errors')).toContainText('週の労働時間')
})

test('2027年になると2027年分が初期表示され、2026年分にも切り替えられる', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-01-05T12:00:00+09:00'))
  await page.goto('/')
  await expect(page.locator('#target-year')).toContainText('対象: 2027年（令和9年）')
  await expect(page.locator('#result-body')).toContainText('2028年度に課税される分')
  await expect(page.locator('#hours-note')).toContainText('2027年10月からは36人以上')
  await expect(page.locator('#year-warning')).toBeHidden()

  await page.selectOption('#incomeYear', '2026')
  await expect(page.locator('#target-year')).toContainText('対象: 2026年（令和8年）')
  await expect(page.locator('#result-body')).toContainText('2027年度に課税される分')
  await expect(page.locator('#hours-note')).toContainText('51人以上の勤務先')
  await expect(page.locator('#hours-note')).not.toContainText('36人')
  await expect(page.locator('.disclaimer')).toContainText('2026年（令和8年）')
})

test('2028年以降の端末では対応外の警告が出る', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2028-01-05T12:00:00+09:00'))
  await page.goto('/')
  await expect(page.locator('#year-warning')).toBeVisible()
  await expect(page.locator('#year-warning')).toContainText('古い可能性')
})

test('CSVに選んだ対象年が入る', async ({ page }) => {
  await page.goto('/')
  await page.selectOption('#incomeYear', '2027')
  const downloadPromise = page.waitForEvent('download')
  await page.click('#export-csv')
  const download = await downloadPromise
  const fs = await import('node:fs')
  const text = fs.readFileSync((await download.path())!, 'utf-8')
  expect(text).toContain('対象年(収入)')
  expect(text.split('\r\n')[1].endsWith(',2027')).toBe(true)
})
