import { test, expect } from '@playwright/test'
import fs from 'node:fs'

test('上限ちょうどの巨大入力でもクラッシュせず表示できる', async ({ page }) => {
  await page.goto('/')
  await page.fill('#sales10Yen', '10000000000000')
  await page.fill('#purchases10Yen', '0')
  await page.fill('#baseSalesYen', '0')
  await page.click('button[type="submit"]')
  await expect(page.locator('#errors')).toHaveText('')
  await expect(page.locator('tr[data-method="standard"]')).toContainText('円')
})

test('上限超過・指数表記・小数・負数はエラーになる', async ({ page }) => {
  await page.goto('/')
  for (const [v, msg] of [
    ['10000000000001', '以下'],
    ['1e15', '数値'],
    ['12.5', '数値'],
    ['-1', '0以上'],
  ] as const) {
    await page.fill('#sales8Yen', v)
    await page.click('button[type="submit"]')
    await expect(page.locator('#errors'), v).toContainText(msg)
  }
})

test('空欄は0として扱われクラッシュしない', async ({ page }) => {
  await page.goto('/')
  for (const id of ['baseSalesYen', 'sales10Yen', 'sales8Yen', 'purchases10Yen', 'purchases8Yen']) {
    await page.fill(`#${id}`, '')
  }
  await page.click('button[type="submit"]')
  await expect(page.locator('#errors')).toHaveText('')
  await expect(page.locator('tr[data-method="standard"]')).toContainText('0円')
})

test('二重クリック・連打でも結果は4行のまま', async ({ page }) => {
  await page.goto('/')
  const btn = page.locator('button[type="submit"]')
  await btn.dblclick()
  await btn.click()
  await expect(page.locator('#result-body tr')).toHaveCount(4)
  await expect(page.locator('#notes li').first()).toBeVisible()
})

test('壊れたlocalStorageがあっても初期値で起動する', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => localStorage.setItem('consumption-tax-compare:input:v1', '{broken'))
  await page.reload()
  await expect(page.locator('#sales10Yen')).toHaveValue('8800000')
  await expect(page.locator('#result-body tr')).toHaveCount(4)
})

test('JSON内に危険な文字列があってもHTMLとして解釈されない', async ({ page }, testInfo) => {
  await page.goto('/')
  const f = testInfo.outputPath('xss.json')
  fs.writeFileSync(
    f,
    JSON.stringify({
      period: '<img src=x onerror=alert(1)>',
      fromExempt: true,
      baseSalesYen: 0, sales10Yen: 0, sales8Yen: 0, purchases10Yen: 0, purchases8Yen: 0,
      simplifiedCategory: 1,
    }),
    'utf-8',
  )
  await page.setInputFiles('#import-file', f)
  await expect(page.locator('#errors')).toContainText('形式が不正')
  expect(await page.locator('img[src="x"]').count()).toBe(0)
})

test('BOM付きJSONをインポートできる（Windowsメモ帳保存を想定）', async ({ page }, testInfo) => {
  await page.goto('/')
  const f = testInfo.outputPath('bom.json')
  fs.writeFileSync(
    f,
    '\uFEFF' + JSON.stringify({
      period: 'ind-2026', fromExempt: true, baseSalesYen: 1, sales10Yen: 2200000,
      sales8Yen: 0, purchases10Yen: 0, purchases8Yen: 0, simplifiedCategory: 6,
    }),
    'utf-8',
  )
  await page.setInputFiles('#import-file', f)
  await expect(page.locator('#sales10Yen')).toHaveValue('2200000')
  await expect(page.locator('#period')).toHaveValue('ind-2026')
})

test('CSVの日本語がUTF-8として正しく復号でき、化け文字を含まない', async ({ page }) => {
  await page.goto('/')
  await page.selectOption('#period', 'ind-2026')
  await page.click('button[type="submit"]')
  const dl = page.waitForEvent('download')
  await page.click('#export-csv')
  const buf = fs.readFileSync((await (await dl).path())!)
  const text = new TextDecoder('utf-8', { fatal: true }).decode(buf)
  expect(text).toContain('2割特例,適用可')
  expect(text).toContain('3割特例,適用不可')
  expect(text).not.toMatch(/\uFFFD|\u00E3\u00E6/)
})

test('課税期間・事業区分の全選択肢で結果が表示される', async ({ page }) => {
  await page.goto('/')
  const periods = await page.locator('#period option').evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value))
  const cats = await page.locator('#simplifiedCategory option').evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value))
  for (const p of periods) {
    for (const c of cats) {
      await page.selectOption('#period', p)
      await page.selectOption('#simplifiedCategory', c)
      await page.click('button[type="submit"]')
      await expect(page.locator('#result-body tr')).toHaveCount(4)
      await expect(page.locator('#errors')).toHaveText('')
    }
  }
})
