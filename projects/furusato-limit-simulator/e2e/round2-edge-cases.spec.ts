import { test, expect } from '@playwright/test'

test('極端な入力: 1億円超・負の扶養人数はエラー、0円は上限0円', async ({ page }) => {
  await page.goto('/')
  await page.fill('#salaryYen', '200000000')
  await page.click('button:has-text("試算する")')
  await expect(page.locator('#errors')).toContainText('1億円以下')

  await page.fill('#salaryYen', '5000000')
  await page.fill('#dependentsGeneral', '-1')
  await page.click('button:has-text("試算する")')
  await expect(page.locator('#errors')).toContainText('0〜20の整数')

  await page.fill('#dependentsGeneral', '0')
  await page.fill('#salaryYen', '0')
  await page.click('button:has-text("試算する")')
  await expect(page.locator('#result')).toContainText('控除上限額の目安: 0円')
})

test('二重操作: 追加ボタンの連打で同じ寄附が重複登録されない', async ({ page }) => {
  await page.goto('/')
  await page.fill('#d-name', '連打市')
  await page.fill('#d-amount', '10000')
  await page.click('#d-add')
  await page.click('#d-add')
  await expect(page.locator('#donation-body tr')).toHaveCount(1)
})

test('対象年以外の寄附は集計から除外される', async ({ page }) => {
  await page.goto('/')
  await page.fill('#d-date', '2025-12-31')
  await page.fill('#d-name', '去年市')
  await page.fill('#d-amount', '10000')
  await page.click('#d-add')
  await expect(page.locator('#donation-total')).toContainText('0円（0自治体）')
  await expect(page.locator('#summary')).toContainText('除外')
})

test('削除と送付済みチェックが保存される', async ({ page }) => {
  await page.goto('/')
  await page.fill('#d-name', 'チェック町')
  await page.fill('#d-amount', '10000')
  await page.click('#d-add')
  await page.check('#donation-body input[type=checkbox]')
  await page.reload()
  await expect(page.locator('#donation-body input[type=checkbox]')).toBeChecked()
  await page.click('#donation-body button:has-text("削除")')
  await expect(page.locator('#donation-body tr')).toHaveCount(0)
})

test('破損したlocalStorageがあっても初期状態で起動する', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('furusato-limit-simulator:state:v1', '{broken'))
  await page.goto('/')
  await expect(page.locator('#salaryYen')).toHaveValue('5000000')
  await expect(page.locator('h1')).toContainText('ふるさと納税')
})

test('CSVの数式インジェクション対策（先頭の = は無害化）', async ({ page }) => {
  await page.goto('/')
  await page.fill('#d-name', '=HYPERLINK("x")')
  await page.fill('#d-amount', '1000')
  await page.click('#d-add')
  const dl = page.waitForEvent('download')
  await page.click('#export-csv')
  const fs = await import('node:fs')
  const text = fs.readFileSync((await (await dl).path())!, 'utf-8')
  expect(text).toContain(`'=HYPERLINK`)
})
