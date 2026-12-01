import { test, expect } from '@playwright/test'

test('巨大な年収でもクラッシュしない', async ({ page }) => {
  await page.goto('/')
  await page.fill('#salaryYen', '1000000000')
  await page.click('button:has-text("上限額を試算する")')
  await expect(page.locator('#errors')).toHaveText('')
  await expect(page.locator('#limit-yen')).toContainText('円')
})

test('負の値・空欄はエラー表示になる', async ({ page }) => {
  await page.goto('/')
  await page.fill('#salaryYen', '-1')
  await page.click('button:has-text("上限額を試算する")')
  await expect(page.locator('#errors')).toContainText('給与年収')
  await page.fill('#salaryYen', '')
  await page.click('button:has-text("上限額を試算する")')
  await expect(page.locator('#limit-panel')).toBeHidden()
})

test('不正な寄附入力はエラーになり記録されない', async ({ page }) => {
  await page.goto('/')
  await page.fill('#d-municipality', '')
  await page.fill('#d-amount', '0')
  await page.click('#add-donation')
  await expect(page.locator('#donation-errors')).toContainText('自治体名')
  await expect(page.locator('#donation-body tr')).toHaveCount(0)
})

test('自治体名のHTMLはエスケープされ実行されない', async ({ page }) => {
  await page.goto('/')
  await page.fill('#d-municipality', '<img src=x onerror="window.__xss=1">')
  await page.fill('#d-amount', '1000')
  await page.click('#add-donation')
  await expect(page.locator('#donation-body')).toContainText('<img')
  expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined()
})

test('不正なJSONのインポートはエラー表示で状態を壊さない', async ({ page }, testInfo) => {
  await page.goto('/')
  await page.fill('#d-municipality', '残る市')
  await page.fill('#d-amount', '1000')
  await page.click('#add-donation')
  const bad = testInfo.outputPath('bad.json')
  const fs = await import('node:fs')
  fs.writeFileSync(bad, '{ broken')
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('#import-json')])
  await chooser.setFiles(bad)
  await expect(page.locator('#donation-errors')).toContainText('JSON')
  await expect(page.locator('#donation-body')).toContainText('残る市')
})

test('保存された入力と寄附がリロード後も復元される', async ({ page }) => {
  await page.goto('/')
  await page.fill('#salaryYen', '6500000')
  await page.click('button:has-text("上限額を試算する")')
  await page.fill('#d-municipality', '復元市')
  await page.fill('#d-amount', '3000')
  await page.click('#add-donation')
  await page.reload()
  await expect(page.locator('#salaryYen')).toHaveValue('6500000')
  await expect(page.locator('#donation-body')).toContainText('復元市')
})

test('スマホ幅(375px)とPC幅(1280px)で横スクロールが発生しない', async ({ page }) => {
  for (const width of [375, 1280]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/')
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)
    expect(overflow, `width=${width}`).toBe(false)
  }
})

test('寄附が複数あっても375px幅で横スクロールしない', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await page.goto('/')
  await page.fill('#d-municipality', '非常に長い名前の自治体名テストテストテスト')
  await page.fill('#d-amount', '123456789')
  await page.click('#add-donation')
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)
  expect(overflow).toBe(false)
})

test('オフライン（ネットワーク切断）でもコア機能が動作する', async ({ page, context }) => {
  await page.goto('/')
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, { timeout: 10000 })
  await context.setOffline(true)
  await page.reload()
  await expect(page.locator('h1')).toHaveText('ふるさと納税 控除上限プランナー')
  await page.fill('#salaryYen', '7000000')
  await page.click('button:has-text("上限額を試算する")')
  await expect(page.locator('#limit-yen')).toContainText('円')
  await context.setOffline(false)
})
