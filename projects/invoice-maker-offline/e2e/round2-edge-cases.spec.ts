import { expect, test } from '@playwright/test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fillItem } from './helpers'

test('全角数字・カンマ・円記号の入力を正しく計算する', async ({ page }) => {
  await page.goto('/')
  await fillItem(page, 0, '全角テスト', '２', '￥１，０００')
  await expect(page.locator('#errors')).toBeEmpty()
  await expect(page.locator('#pv-total-amount')).toHaveText('¥2,200')
})

test('巨大な金額はエラーになりクラッシュしない', async ({ page }) => {
  await page.goto('/')
  await fillItem(page, 0, '巨大', '99999', '99999999999999')
  await expect(page.locator('#errors')).toContainText('単価が大きすぎます')
  await fillItem(page, 0, '巨大', '1.999', '100')
  await expect(page.locator('#errors')).toContainText('数量')
})

test('HTMLを含む入力がそのまま文字として表示され、実行されない', async ({ page }) => {
  await page.goto('/')
  let dialog = false
  page.on('dialog', () => { dialog = true })
  await page.fill('#clientName', '<img src=x onerror=alert(1)>')
  await fillItem(page, 0, '<script>alert(1)</script>', '1', '100')
  await expect(page.locator('#preview')).toContainText('<script>alert(1)</script>')
  await expect(page.locator('#preview img')).toHaveCount(0)
  expect(dialog).toBe(false)
})

test('リロード後も入力内容が復元される', async ({ page }) => {
  await page.goto('/')
  await page.fill('#issuerName', '復元テスト事務所')
  await page.fill('#clientName', '復元商事')
  await fillItem(page, 0, '復元品目', '3', '1200', '8')
  await page.reload()
  await expect(page.locator('#issuerName')).toHaveValue('復元テスト事務所')
  await expect(page.locator('#clientName')).toHaveValue('復元商事')
  await expect(page.locator('#items-body tr').first().locator('.it-name')).toHaveValue('復元品目')
  await expect(page.locator('#items-body tr').first().locator('.it-rate')).toHaveValue('8')
})

test('バックアップJSONのエクスポート→全削除→インポートで復元できる', async ({ page }) => {
  await page.goto('/')
  await page.fill('#issuerName', '往復テスト')
  await page.fill('#clientName', '往復商事')
  await fillItem(page, 0, '往復品目', '1', '777')
  await page.click('#save-doc')
  const dl = page.waitForEvent('download')
  await page.click('#export-json')
  const download = await dl
  expect(download.suggestedFilename()).toMatch(/^invoice-maker-backup-\d{4}-\d{2}-\d{2}\.json$/)
  const file = await download.path()
  const text = fs.readFileSync(file!, 'utf-8')
  expect(text).toContain('往復テスト')
  expect(text).not.toContain(String.fromCharCode(0xfffd))

  page.once('dialog', (d) => d.accept())
  await page.click('#clear-data')
  await expect(page.locator('#issuerName')).toHaveValue('')
  await expect(page.locator('#saved-list li.empty')).toBeVisible()

  await page.setInputFiles('#import-json', file!)
  await expect(page.locator('#issuerName')).toHaveValue('往復テスト')
  await expect(page.locator('#clientName')).toHaveValue('往復商事')
  await expect(page.locator('#saved-list li')).toHaveCount(1)
})

test('壊れたJSONの取り込みはエラー表示で、既存データを壊さない', async ({ page }) => {
  await page.goto('/')
  await page.fill('#clientName', '既存データ')
  const tmp = path.join(os.tmpdir(), 'broken-backup.json')
  fs.writeFileSync(tmp, '{broken', 'utf-8')
  await page.setInputFiles('#import-json', tmp)
  await expect(page.locator('#status')).toContainText('読み込みに失敗')
  await expect(page.locator('#clientName')).toHaveValue('既存データ')
})

test('明細CSVの書き出し→取り込みで明細が復元される', async ({ page }) => {
  await page.goto('/')
  await fillItem(page, 0, '品目A', '2', '1500', '8')
  await page.click('#add-item')
  await fillItem(page, 1, '値引き', '1', '-300', '10')
  const dl = page.waitForEvent('download')
  await page.click('#export-csv')
  const file = await (await dl).path()
  await page.click('#new-doc')
  await page.setInputFiles('#import-csv', file!)
  await expect(page.locator('#items-body tr')).toHaveCount(2)
  await expect(page.locator('#items-body tr').nth(1).locator('.it-price')).toHaveValue('-300')
  await expect(page.locator('#items-body tr').first().locator('.it-rate')).toHaveValue('8')
})

test('登録番号の形式エラーが警告される', async ({ page }) => {
  await page.goto('/')
  await page.fill('#registrationNumber', 'T123')
  await expect(page.locator('#warnings')).toContainText('登録番号の形式が正しくありません')
  await page.fill('#registrationNumber', 'ｔ１２３４５６７８９０１２３')
  await expect(page.locator('#warnings')).not.toContainText('登録番号の形式')
})

test('スマホ幅(375px)・PC幅(1280px)で横スクロールが発生しない', async ({ page }) => {
  await page.goto('/')
  await fillItem(page, 0, '非常に長い品名のテスト項目名がここに入ります長い長い長い', '1', '123456')
  for (const width of [375, 1280]) {
    await page.setViewportSize({ width, height: 800 })
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)
    expect(overflow, `width=${width}`).toBe(false)
  }
})

test('ネットワーク遮断(オフライン)でもリロードして利用できる', async ({ page, context }) => {
  await page.goto('/')
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await page.reload()
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await context.setOffline(true)
  await page.reload()
  await expect(page.locator('h1')).toHaveText('インボイス対応 請求書メーカー')
  await fillItem(page, 0, 'オフライン品目', '1', '1000')
  await expect(page.locator('#pv-total-amount')).toHaveText('¥1,100')
  await context.setOffline(false)
})

test('外部ドメインへの通信が発生しない', async ({ page }) => {
  const external: string[] = []
  page.on('request', (r) => {
    const u = new URL(r.url())
    if (!['127.0.0.1', 'localhost'].includes(u.hostname) && u.protocol.startsWith('http')) external.push(r.url())
  })
  await page.goto('/')
  await fillItem(page, 0, '通信確認', '1', '100')
  expect(external).toEqual([])
})

test('印刷表示では入力フォームが隠れ、書類のみが表示される', async ({ page }) => {
  await page.goto('/')
  await page.fill('#clientName', '印刷テスト')
  await fillItem(page, 0, '印刷品目', '1', '1000')
  await page.emulateMedia({ media: 'print' })
  await expect(page.locator('#editor')).toBeHidden()
  await expect(page.locator('#actions')).toBeHidden()
  await expect(page.locator('#preview')).toBeVisible()
  await expect(page.locator('#preview')).toContainText('印刷テスト 御中')
})
