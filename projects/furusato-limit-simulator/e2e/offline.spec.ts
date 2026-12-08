import { test, expect } from '@playwright/test'

test('一度開けばオフラインでも計算できる', async ({ page, context }) => {
  await page.goto('/')
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await page.reload() // SWの制御下に入れる
  await expect(page.locator('#limit')).toBeVisible()
  await context.setOffline(true)
  await page.reload()
  await page.fill('#salaryYen', '500万')
  await page.click('button[type="submit"]')
  await expect(page.locator('#limit')).toHaveText('61,000円')
  await context.setOffline(false)
})
