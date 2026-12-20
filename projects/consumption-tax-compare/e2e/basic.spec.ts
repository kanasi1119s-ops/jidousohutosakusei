import { test, expect } from '@playwright/test'
import fs from 'node:fs'

test('日本語の見出し・ボタン・免責が正しく表示される', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('h1')).toHaveText('消費税 納付額比較')
  await expect(page.getByText('登録不要')).toBeVisible()
  await expect(page.locator('button[type="submit"]')).toHaveText('比較する')
  await expect(page.locator('.disclaimer')).toContainText('税務上の助言に代わるものではありません')
})

test('初期表示で4方式が表示され、3割特例が最小になる', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('#result-body tr')).toHaveCount(4)
  await expect(page.locator('tr[data-method="three-wari"]')).toContainText('240,000円')
  await expect(page.locator('tr.cheapest')).toContainText('3割特例')
  await expect(page.locator('tr[data-method="two-wari"]')).toContainText('適用不可')
})

test('課税期間を令和8年分にすると2割特例が適用可になる', async ({ page }) => {
  await page.goto('/')
  await page.selectOption('#period', 'ind-2026')
  await page.click('button[type="submit"]')
  await expect(page.locator('tr[data-method="two-wari"]')).toContainText('160,000円')
  await expect(page.locator('tr.cheapest')).toContainText('2割特例')
})

test('全角数字・カンマでも入力できる', async ({ page }) => {
  await page.goto('/')
  await page.fill('#sales10Yen', '８，８００，０００')
  await page.fill('#purchases10Yen', '２２０００００')
  await page.click('button[type="submit"]')
  await expect(page.locator('#errors')).toHaveText('')
  await expect(page.locator('tr[data-method="standard"]')).toContainText('600,000円')
})

test('不正な入力でエラーメッセージが表示される', async ({ page }) => {
  await page.goto('/')
  await page.fill('#sales10Yen', 'あいう')
  await page.click('button[type="submit"]')
  await expect(page.locator('#errors')).toContainText('課税売上（10%）')
  await expect(page.locator('#summary')).toBeHidden()
})

test('CSVエクスポートがBOM付きUTF-8で日本語ヘッダーを含む', async ({ page }) => {
  await page.goto('/')
  const downloadPromise = page.waitForEvent('download')
  await page.click('#export-csv')
  const download = await downloadPromise
  expect(download.suggestedFilename()).toMatch(/^consumption-tax-compare-\d{4}-\d{2}-\d{2}\.csv$/)
  const buf = fs.readFileSync((await download.path())!)
  expect([buf[0], buf[1], buf[2]]).toEqual([0xef, 0xbb, 0xbf])
  const text = buf.toString('utf-8')
  expect(text).toContain('方式,適用可否')
  expect(text).not.toContain('\uFFFD')
})

test('設定のエクスポート/インポートを往復できる', async ({ page }) => {
  await page.goto('/')
  await page.fill('#sales10Yen', '3300000')
  await page.click('button[type="submit"]')
  const downloadPromise = page.waitForEvent('download')
  await page.click('#export-json')
  const download = await downloadPromise
  expect(download.suggestedFilename()).toBe('consumption-tax-compare-settings.json')
  const jsonPath = (await download.path())!

  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await page.fill('#sales10Yen', '999')
  await page.setInputFiles('#import-file', jsonPath)
  await expect(page.locator('#sales10Yen')).toHaveValue('3300000')
})

test('不正なJSONのインポートはエラー表示になり既存入力を壊さない', async ({ page }, testInfo) => {
  await page.goto('/')
  const bad = testInfo.outputPath('bad.json')
  fs.writeFileSync(bad, '{"period":"nope"}', 'utf-8')
  await page.setInputFiles('#import-file', bad)
  await expect(page.locator('#errors')).toContainText('形式が不正')
  await expect(page.locator('#sales10Yen')).toHaveValue('8800000')
})

test('保存された入力がリロード後も復元される', async ({ page }) => {
  await page.goto('/')
  await page.fill('#sales8Yen', '1080000')
  await page.click('button[type="submit"]')
  await page.reload()
  await expect(page.locator('#sales8Yen')).toHaveValue('1080000')
})

test('スマホ幅・PC幅で横スクロールが発生しない', async ({ page }) => {
  for (const width of [375, 1280]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/')
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    )
    expect(overflow, `width=${width}`).toBe(false)
  }
})

test('外部ドメインへのリクエストが発生しない', async ({ page }) => {
  const external: string[] = []
  page.on('request', (r) => {
    const u = new URL(r.url())
    if (!['127.0.0.1', 'localhost'].includes(u.hostname) && u.protocol.startsWith('http')) external.push(r.url())
  })
  await page.goto('/')
  await page.click('button[type="submit"]')
  expect(external).toEqual([])
})

test('オフライン（ネットワーク切断）でもコア機能が動作する', async ({ page, context }) => {
  await page.goto('/')
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, { timeout: 10000 })
  await context.setOffline(true)
  await page.reload()
  await expect(page.locator('h1')).toHaveText('消費税 納付額比較')
  await page.fill('#sales10Yen', '5500000')
  await page.click('button[type="submit"]')
  await expect(page.locator('#result-body tr')).toHaveCount(4)
  await context.setOffline(false)
})

test('仕入超過は還付見込として表示される', async ({ page }) => {
  await page.goto('/')
  await page.fill('#purchases10Yen', '11000000')
  await page.click('button[type="submit"]')
  await expect(page.locator('tr[data-method="standard"]')).toContainText('還付見込')
  await expect(page.locator('tr[data-method="standard"]')).not.toContainText('-')
})

test('スマホ幅でも表の各セルが折り返さず表示される（表内スクロール）', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 900 })
  await page.goto('/')
  const h = await page.locator('tr[data-method="standard"] td').first().evaluate((e) => e.getBoundingClientRect().height)
  expect(h).toBeLessThan(60)
})
