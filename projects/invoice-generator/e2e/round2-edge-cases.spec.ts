import { test, expect } from '@playwright/test'

test('不正なJSONを読み込むとエラー表示になりデータは壊れない', async ({ page }) => {
  await page.goto('/')
  await page.fill('#client-name', '無事なデータ')
  await page.setInputFiles('#import-file', { name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('これはJSONではありません') })
  await expect(page.locator('#status')).toContainText('読み込みに失敗しました')
  await expect(page.locator('#client-name')).toHaveValue('無事なデータ')
})

test('数値欄に文字を入れてもクラッシュせず0円扱いになる', async ({ page }) => {
  await page.goto('/')
  const row = page.locator('.item-row').first()
  await row.locator('input').nth(3).fill('abc')
  await expect(page.locator('#pv-total-value')).toHaveText('¥0')
  await expect(row.locator('input').nth(3)).toHaveClass(/invalid/)
})

test('巨大な金額でもクラッシュしない', async ({ page }) => {
  await page.goto('/')
  const row = page.locator('.item-row').first()
  await row.locator('input').nth(3).fill('999999999999')
  await expect(page.locator('#pv-total-value')).toContainText('¥')
})

test('HTMLを含む入力がそのままテキストとして表示される（XSS対策）', async ({ page }) => {
  await page.goto('/')
  let dialogs = 0
  page.on('dialog', () => dialogs++)
  await page.fill('#client-name', '<img src=x onerror=alert(1)>')
  await expect(page.locator('#preview')).toContainText('<img src=x onerror=alert(1)>')
  expect(await page.locator('#preview img').count()).toBe(0)
  expect(dialogs).toBe(0)
})

test('登録番号の形式が不正だと警告が出る', async ({ page }) => {
  await page.goto('/')
  await page.fill('#issuer-reg', 'T123')
  await expect(page.locator('#warnings')).toContainText('13桁')
  await page.fill('#issuer-reg', 'T1234567890123')
  await expect(page.locator('#warnings')).not.toContainText('13桁')
})

test('PC幅・スマホ幅で横スクロールが発生しない', async ({ page }) => {
  for (const w of [375, 1280]) {
    await page.setViewportSize({ width: w, height: 900 })
    await page.goto('/')
    await page.fill('#client-name', '非常に長い請求先名称株式会社サンプルサンプルサンプルサンプルサンプルサンプル')
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)
    expect(overflow, `width=${w}`).toBe(false)
  }
})

test('オフライン（ネットワーク切断）でもコア機能が動作する', async ({ page, context }) => {
  await page.goto('/')
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, { timeout: 10000 })
  await context.setOffline(true)
  await page.reload()
  await expect(page.locator('h1')).toHaveText('請求書ジェネレーター')
  await page.locator('.item-row').first().locator('input').nth(3).fill('2000')
  await expect(page.locator('#pv-total-value')).toHaveText('¥2,200')
  await context.setOffline(false)
})

test('複製・新規作成で複数の請求書を切り替えられる', async ({ page }) => {
  await page.goto('/')
  await page.fill('#client-name', 'A社')
  await page.click('#btn-dup')
  await expect(page.locator('#inv-number')).toHaveValue(/-copy$/)
  await page.click('#btn-new')
  await expect(page.locator('#client-name')).toHaveValue('')
  expect(await page.locator('#invoice-select option').count()).toBe(3)
})
