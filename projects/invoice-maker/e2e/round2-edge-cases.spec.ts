import { expect, test } from '@playwright/test'

test('全角数字・カンマ入力を数値として扱う', async ({ page }) => {
  await page.goto('/')
  await page.locator('[data-item="name"]').first().fill('作業')
  await page.locator('[data-item="quantity"]').first().fill('２')
  await page.locator('[data-item="unitPrice"]').first().fill('１２，０００')
  await expect(page.locator('#preview')).toContainText('¥24,000')
  await page.locator('[data-item="unitPrice"]').first().blur()
  await expect(page.locator('[data-item="unitPrice"]').first()).toHaveValue('12,000')
})

test('不正な数値は無効表示になりクラッシュしない', async ({ page }) => {
  await page.goto('/')
  const price = page.locator('[data-item="unitPrice"]').first()
  await price.fill('あいう')
  await expect(price).toHaveAttribute('aria-invalid', 'true')
  await expect(page.locator('#preview')).toBeVisible()
})

test('HTMLを含む入力が実行されず、文字として表示される（XSS）', async ({ page }) => {
  await page.goto('/')
  await page.fill('#f-clientName', '<img src=x onerror="window.__xss=1">')
  await page.fill('#f-notes', '<script>window.__xss=1</script>')
  await expect(page.locator('#preview')).toContainText('<img src=x onerror="window.__xss=1">')
  expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined()
  expect(await page.locator('#preview img').count()).toBe(0)
})

test('登録番号が不正だと発行前の確認事項に警告が出る', async ({ page }) => {
  await page.goto('/')
  await page.locator('#issuer-details summary').click()
  await page.fill('#i-registrationNumber', 'T123')
  await expect(page.locator('#warnings')).toContainText('数字13桁の形式')
  await page.fill('#i-registrationNumber', 'ｔ１２３４５６７８９０１２３')
  await expect(page.locator('#warnings')).not.toContainText('数字13桁の形式')
  await expect(page.locator('#preview')).toContainText('登録番号: T1234567890123')
})

test('不正なバックアップファイルはエラー表示され、既存データは壊れない', async ({ page }) => {
  await page.goto('/')
  await page.fill('#f-clientName', '残るべきデータ')
  await page.setInputFiles('#import-file', { name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{"x":1}') })
  await expect(page.locator('#status')).toContainText('対応していない')
  await expect(page.locator('#f-clientName')).toHaveValue('残るべきデータ')
})

test('巨大な金額・大量の明細でも表示が崩れず計算できる', async ({ page }) => {
  await page.goto('/')
  await page.locator('[data-item="unitPrice"]').first().fill('999999999999')
  await page.locator('[data-item="name"]').first().fill('x'.repeat(300))
  await expect(page.locator('#preview')).toContainText('¥1,099,999,999,998')
  for (let i = 0; i < 20; i++) await page.click('#btn-add-item')
  await expect(page.locator('tr[data-item-id]')).toHaveCount(21)
})

test('横スクロールが発生しない（スマホ幅〜PC幅）', async ({ page }) => {
  for (const width of [375, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/')
    await page.locator('[data-item="name"]').first().fill('とても長い品名の明細行です。'.repeat(5))
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(overflow, `width=${width}`).toBeLessThanOrEqual(0)
  }
})

test('オフラインでも開けて、保存済みデータが表示される', async ({ page, context }) => {
  await page.goto('/')
  await page.fill('#f-clientName', 'オフライン確認')
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await page.reload() // SWの制御下に入る
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null)
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('heading', { name: '請求書メーカー', level: 1 })).toBeVisible()
  await expect(page.locator('#f-clientName')).toHaveValue('オフライン確認')
  await context.setOffline(false)
})
