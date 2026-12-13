import { test, expect } from '@playwright/test'

test('必須項目が空だとエラー表示され、保存されない', async ({ page }) => {
  await page.goto('/')
  await page.fill('#number', '')
  await page.fill('#clientName', '')
  await page.click('#save')
  await expect(page.locator('#errors')).toContainText('請求先名を入力してください')
  await expect(page.locator('#status')).toContainText('保存できません')
  await expect(page.locator('#saved')).toContainText('保存済みの請求書はありません')
})

test('登録番号の形式が不正だとエラーになる', async ({ page }) => {
  await page.goto('/')
  await page.fill('#issuerReg', 'T123')
  await expect(page.locator('#errors')).toContainText('登録番号は「T」+13桁')
})

test('登録番号が未入力だと適格請求書でない旨の注意が出る', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('#warnings')).toContainText('適格請求書として扱われません')
})

test('巨大な金額でもクラッシュしない', async ({ page }) => {
  await page.goto('/')
  await page.fill('.i-price', '900000000')
  await page.fill('.i-qty', '99999')
  await expect(page.locator('#preview .sheet')).toContainText('ご請求金額')
})

test('HTMLタグを入力してもスクリプトとして実行されない', async ({ page }) => {
  await page.goto('/')
  await page.fill('#clientName', '<img src=x onerror=window.__xss=1>')
  await expect(page.locator('#preview .client')).toContainText('<img src=x')
  expect(await page.evaluate(() => (window as any).__xss)).toBeUndefined()
  expect(await page.locator('#preview img').count()).toBe(0)
})

test('不正なJSONをインポートしてもクラッシュせずエラー表示', async ({ page }) => {
  await page.goto('/')
  await page.setInputFiles('#importJson', {
    name: 'bad.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"app":"other"}', 'utf-8'),
  })
  await expect(page.locator('#status')).toContainText('バックアップファイルではありません')
})

test('明細を全て削除しても1行は残る', async ({ page }) => {
  await page.goto('/')
  await page.click('.i-del')
  await expect(page.locator('.item')).toHaveCount(1)
})

test('スマホ幅・PC幅で横スクロールが発生しない', async ({ page }) => {
  for (const w of [375, 1280]) {
    await page.setViewportSize({ width: w, height: 900 })
    await page.goto('/')
    await page.fill('.i-desc', 'とても長い品名'.repeat(10))
    const over = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)
    expect(over, `width=${w}`).toBe(false)
  }
})

test('オフラインでも作成できる', async ({ page, context }) => {
  await page.goto('/')
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, { timeout: 10000 })
  await context.setOffline(true)
  await page.reload()
  await expect(page.locator('h1')).toHaveText('インボイス対応 請求書ジェネレーター')
  await page.fill('#clientName', 'オフライン商事')
  await expect(page.locator('#preview .client')).toContainText('オフライン商事 御中')
  await context.setOffline(false)
})
