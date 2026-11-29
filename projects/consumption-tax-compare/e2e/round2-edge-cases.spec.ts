import { test, expect } from '@playwright/test'

test('巨大な入力（上限内）でもクラッシュしない', async ({ page }) => {
  await page.goto('/')
  await page.fill('.s-amount', '999999999999')
  await page.click('button[type="submit"]')
  await expect(page.locator('#errors')).toHaveText('')
  await expect(page.locator('#result-body tr')).toHaveCount(5)
})

test('上限超過・負数はエラーになる', async ({ page }) => {
  await page.goto('/')
  await page.fill('.s-amount', '99999999999999')
  await page.click('button[type="submit"]')
  await expect(page.locator('#errors')).toContainText('1兆円')
  await page.fill('.s-amount', '-5')
  await page.click('button[type="submit"]')
  await expect(page.locator('#errors')).toContainText('0以上')
})

test('空欄のまま送信しても0円として計算できる', async ({ page }) => {
  await page.goto('/')
  await page.fill('.s-amount', '')
  await page.fill('#purchase10Yen', '')
  await page.click('button[type="submit"]')
  await expect(page.locator('#errors')).toHaveText('')
  await expect(page.locator('#result-body')).toContainText('0円')
})

test('二重クリックでも結果が壊れない', async ({ page }) => {
  await page.goto('/')
  await page.dblclick('button[type="submit"]')
  await expect(page.locator('#result-body tr')).toHaveCount(5)
})

test('最後の1行は削除できない', async ({ page }) => {
  await page.goto('/')
  await page.locator('.s-del').first().click()
  await expect(page.locator('.sales-row')).toHaveCount(1)
})

test('基準期間が5,000万円超だと簡易課税は対象外と表示される', async ({ page }) => {
  await page.goto('/')
  await page.fill('#baseTaxableSalesYen', '60000000')
  await page.click('button[type="submit"]')
  await expect(page.locator('#result-body tr.na').first()).toContainText('簡易課税')
})

test('PC幅(1280px)でもレイアウトが崩れない', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto('/')
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)
  expect(overflow).toBe(false)
})

test('文字化け文字(U+FFFD)が画面に含まれない', async ({ page }) => {
  await page.goto('/')
  const text = await page.locator('body').innerText()
  expect(text.includes(String.fromCharCode(0xfffd))).toBe(false)
})

test('オフラインでもコア機能が動作する', async ({ page, context }) => {
  await page.goto('/')
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, { timeout: 10000 })
  await context.setOffline(true)
  await page.reload()
  await expect(page.locator('h1')).toHaveText('消費税 申告方式かんたん比較')
  await page.click('button[type="submit"]')
  await expect(page.locator('#result-body tr')).toHaveCount(5)
  await context.setOffline(false)
})
