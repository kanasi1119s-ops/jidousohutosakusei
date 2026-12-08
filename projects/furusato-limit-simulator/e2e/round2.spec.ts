import { test, expect } from '@playwright/test'

test('社会保険料に不正な文字列を入れるとエラー', async ({ page }) => {
  await page.goto('/')
  await page.fill('#socialInsuranceYen', 'あ')
  await page.click('button[type="submit"]')
  await expect(page.locator('#errors')).toContainText('社会保険料')
})

test('巨大な年収（10億円）でもクラッシュせず表示される', async ({ page }) => {
  await page.goto('/')
  await page.fill('#salaryYen', '100000万')
  await page.click('button[type="submit"]')
  await expect(page.locator('#limit')).toContainText('円')
})

test('扶養人数に小数・負数を入れるとエラー', async ({ page }) => {
  await page.goto('/')
  await page.fill('#dependentsGeneral', '1.5')
  await page.click('button[type="submit"]')
  await expect(page.locator('#errors')).toContainText('扶養親族')
  await page.fill('#dependentsGeneral', '-1')
  await page.click('button[type="submit"]')
  await expect(page.locator('#errors')).toContainText('扶養親族')
})

test('連打しても結果が安定している', async ({ page }) => {
  await page.goto('/')
  for (let i = 0; i < 5; i++) await page.click('button[type="submit"]')
  await expect(page.locator('#ref-body tr')).toHaveCount(9)
})

test('配偶者・扶養の選択で上限が下がる', async ({ page }) => {
  await page.goto('/')
  await page.fill('#salaryYen', '500万')
  await page.selectOption('#spouse', 'deduct')
  await page.click('button[type="submit"]')
  await expect(page.locator('#limit')).toHaveText('49,000円')
})
