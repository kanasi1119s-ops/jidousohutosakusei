import { test, expect } from '@playwright/test'

test('HTMLタグを含む入力がそのまま文字として表示される（XSS対策）', async ({ page }) => {
  await page.goto('/')
  await page.fill('#clientName', '<img src=x onerror=alert(1)>')
  await expect(page.locator('#preview .client')).toContainText('<img src=x onerror=alert(1)>')
  await expect(page.locator('#preview img')).toHaveCount(0)
})

test('数量・単価に文字を入力しても画面が壊れず、保存時にエラーになる', async ({ page }) => {
  await page.goto('/')
  await page.fill('#issuerName', 'A')
  await page.fill('#clientName', 'B')
  await page.fill('#item-desc-0', 'x')
  await page.fill('#item-qty-0', 'abc')
  await expect(page.locator('#doc-total')).toContainText('¥0')
  await page.click('#save')
  await expect(page.locator('#errors')).toContainText('数量')
})

test('明細を全部削除すると保存できない', async ({ page }) => {
  await page.goto('/')
  await page.click('#item-remove-0')
  await page.fill('#issuerName', 'A')
  await page.fill('#clientName', 'B')
  await page.click('#save')
  await expect(page.locator('#errors')).toContainText('明細を1行以上')
})

test('巨大な金額はエラーになる', async ({ page }) => {
  await page.goto('/')
  await page.fill('#item-price-0', '99999999999999')
  await page.click('#save')
  await expect(page.locator('#errors')).toContainText('大きすぎ')
})

test('税込入力モードで内税計算される', async ({ page }) => {
  await page.goto('/')
  await page.selectOption('#priceMode', 'inclusive')
  await page.fill('#item-price-0', '1100')
  await expect(page.locator('#doc-summary tbody tr').first()).toContainText('¥1,000')
  await expect(page.locator('#doc-total')).toContainText('¥1,100')
})

test('登録番号なしでは適格請求書ではない旨の注記が出る', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('#doc-noreg')).toBeVisible()
  await page.fill('#issuerReg', 'T1234567890123')
  await expect(page.locator('#doc-noreg')).toHaveCount(0)
})

test('375px幅でも横スクロールが発生しない', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await page.goto('/')
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow).toBeLessThanOrEqual(0)
})

test('オフラインでも再読み込み後に動作する', async ({ page, context }) => {
  await page.goto('/')
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await page.reload()
  await context.setOffline(true)
  await page.reload()
  await expect(page.locator('h1')).toHaveText('インボイス対応 請求書ジェネレーター')
  await page.fill('#item-price-0', '500')
  await expect(page.locator('#doc-total')).toContainText('¥550')
  await context.setOffline(false)
})

test('外部ドメインへのリクエストが発生しない', async ({ page }) => {
  const external: string[] = []
  page.on('request', (r) => {
    if (!r.url().startsWith('http://127.0.0.1:4173') && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) external.push(r.url())
  })
  await page.goto('/')
  await page.fill('#clientName', 'x')
  expect(external).toEqual([])
})
