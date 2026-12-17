import { test, expect } from '@playwright/test'

test('Service Worker 登録後はオフラインでも開いて試算できる', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'chromium のみ')
  await page.goto('/')
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await page.reload()
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await context.setOffline(true)
  await page.reload()
  await expect(page.locator('h1')).toHaveText('ふるさと納税 上限額シミュレーター')
  await page.fill('#salaryYen', '6000000')
  await page.click('#sim-form button[type="submit"]')
  await expect(page.locator('#limit')).not.toHaveText('')
  await context.setOffline(false)
})

test('外部ドメインへのリクエストが発生しない', async ({ page }) => {
  const external: string[] = []
  page.on('request', (r) => {
    const u = new URL(r.url())
    if (u.hostname !== '127.0.0.1' && !r.url().startsWith('data:')) external.push(r.url())
  })
  await page.goto('/')
  await page.waitForLoadState('networkidle')
  expect(external).toEqual([])
})

for (const w of [375, 1280]) {
  test(`幅${w}pxで横スクロールが発生しない`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 800 })
    await page.goto('/')
    await page.fill('#d-muni', 'とても長い自治体名テスト'.repeat(3))
    await page.fill('#d-amount', '10000')
    await page.click('#donation-form button[type="submit"]')
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)
    expect(overflow).toBe(false)
  })
}
