import { expect, test } from '@playwright/test'

test('CSP違反・コンソールエラー・外部リクエストが発生しない', async ({ page }) => {
  const errors: string[] = []
  const external: string[] = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('request', (r) => { if (!r.url().startsWith('http://127.0.0.1:4173')) external.push(r.url()) })
  await page.goto('/')
  await page.fill('[data-inv="customer"]', 'テスト')
  await page.getByRole('button', { name: '＋ 明細を追加' }).click()
  await page.waitForTimeout(300)
  expect(errors).toEqual([])
  expect(external).toEqual([])
})

test('印刷表示ではプレビューのみが表示される', async ({ page }) => {
  await page.goto('/')
  await page.fill('[data-inv="customer"]', '印刷テスト')
  await page.emulateMedia({ media: 'print' })
  await expect(page.locator('#preview')).toBeVisible()
  await expect(page.locator('#h-form')).toBeHidden()
  await expect(page.locator('.foot')).toBeHidden()
  await expect(page.locator('#saved')).toBeHidden()
})

test('巨大金額・不正な数量でも崩れず計算できる', async ({ page }) => {
  await page.goto('/')
  await page.fill('[data-item-field="quantity"]', '99999')
  await page.fill('[data-item-field="unitPrice"]', '9999999')
  await expect(page.locator('#preview .doc-total strong')).toContainText('¥1,099,988,890,001')
  await page.fill('[data-item-field="quantity"]', 'あいう')
  await expect(page.locator('#preview .doc-total strong')).toHaveText('¥0')
})

test('明細を全削除すると警告が出る・軽減税率の注記が出る', async ({ page }) => {
  await page.goto('/')
  await page.selectOption('[data-item-field="taxRate"]', '8')
  await expect(page.locator('#preview')).toContainText('※は軽減税率（8%）対象')
  await page.getByRole('button', { name: '削除' }).first().click()
  await expect(page.locator('#problems')).toContainText('明細がありません')
})

test('二重クリックで保存しても1件のみ（同一ID上書き）', async ({ page }) => {
  await page.goto('/')
  await page.fill('[data-inv="customer"]', '二重保存')
  const b = page.getByRole('button', { name: 'この請求書を保存' })
  await b.dblclick()
  await expect(page.locator('#saved tbody tr')).toHaveCount(1)
})

test('複製すると別番号の未保存コピーになる', async ({ page }) => {
  await page.goto('/')
  await page.fill('[data-inv="customer"]', '複製元')
  await page.getByRole('button', { name: 'この請求書を保存' }).click()
  await page.getByRole('button', { name: '複製' }).click()
  await expect(page.locator('[data-inv="customer"]')).toHaveValue('複製元')
  await page.getByRole('button', { name: 'この請求書を保存' }).click()
  await expect(page.locator('#saved tbody tr')).toHaveCount(2)
})

test('CSV: 数式として解釈される宛名は無害化される', async ({ page }) => {
  await page.goto('/')
  await page.fill('[data-inv="customer"]', '=1+1')
  await page.getByRole('button', { name: 'この請求書を保存' }).click()
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '一覧をCSVでダウンロード' }).click()])
  const fs = await import('node:fs')
  expect(fs.readFileSync((await dl.path()) as string, 'utf-8')).toContain("'=1+1")
})

test('スマホ幅・PC幅でプレビューがはみ出さない', async ({ page }) => {
  await page.goto('/')
  for (const w of [375, 768, 1280]) {
    await page.setViewportSize({ width: w, height: 900 })
    const over = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)
    expect(over, `width ${w}`).toBe(false)
  }
})
