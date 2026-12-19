import { test, expect } from '@playwright/test'

test('巨大な数量×単価はエラーになり金額が壊れない', async ({ page }) => {
  await page.goto('/')
  await page.fill('[aria-label="数量1"]', '9999999')
  await page.fill('[aria-label="単価1"]', '9999999999')
  await expect(page.locator('#errors')).toContainText('大きすぎ')
})

test('支払期限が請求日より前なら警告する', async ({ page }) => {
  await page.goto('/')
  await page.fill('#inv-date', '2026-12-19')
  await page.fill('#inv-due', '2026-12-01')
  await expect(page.locator('#errors')).toContainText('支払期限')
})

test('不正な数量・単価（文字）でエラー、空白のみの品名は明細に出ない', async ({ page }) => {
  await page.goto('/')
  await page.fill('[aria-label="数量1"]', 'abc')
  await expect(page.locator('#errors')).toContainText('数量')
  await page.fill('[aria-label="品名1"]', '   ')
  await expect(page.locator('#preview table.items tbody tr')).toHaveCount(0)
})

test('明細の追加・削除と二重クリックで最後の1行は残る', async ({ page }) => {
  await page.goto('/')
  await page.click('#add-line')
  await expect(page.locator('#lines .line')).toHaveCount(2)
  await page.click('[aria-label="明細1を削除"]')
  await page.click('[aria-label="明細1を削除"]')
  await expect(page.locator('#lines .line')).toHaveCount(1)
})

test('新しい請求書の番号が重複せず連番になる', async ({ page }) => {
  await page.goto('/')
  await page.fill('#issuer-name', 'A'); await page.fill('#issuer-reg', 'T1234567890123')
  await page.click('#save')
  await page.click('#new-invoice')
  const n2 = await page.inputValue('#inv-number')
  await page.click('#save')
  await expect(page.locator('#saved-list li:not(.empty)')).toHaveCount(2)
  expect(n2).toMatch(/-002$/)
})

test('印刷時は入力欄が隠れ、請求書本体のみ表示される', async ({ page }) => {
  await page.goto('/')
  await page.emulateMedia({ media: 'print' })
  await expect(page.locator('.editor')).toBeHidden()
  await expect(page.locator('#preview')).toBeVisible()
})

test('保存済みを開いて編集し上書き保存できる', async ({ page }) => {
  await page.goto('/')
  await page.fill('#inv-client', '旧取引先')
  await page.click('#save')
  await page.fill('#inv-client', '新取引先')
  await page.click('#save')
  await expect(page.locator('#saved-list li:not(.empty)')).toHaveCount(1)
  await expect(page.locator('#saved-list')).toContainText('新取引先')
})
