import { test, expect, type Page } from '@playwright/test'
import fs from 'node:fs'

async function fillBasic(page: Page) {
  await page.fill('#issuerName', '山田デザイン')
  await page.fill('#issuerReg', 'T1234567890123')
  await page.fill('#clientName', '株式会社サンプル')
  await page.fill('.i-desc', 'ロゴデザイン制作')
  await page.fill('.i-qty', '1')
  await page.fill('.i-price', '100000')
}

test('日本語の見出し・ボタンが正しく表示される', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('h1')).toHaveText('インボイス対応 請求書ジェネレーター')
  await expect(page.locator('#save')).toHaveText('この請求書を保存')
  await expect(page.locator('#print')).toHaveText('印刷 / PDF保存')
})

test('入力に応じて請求書プレビューと税額が計算される', async ({ page }) => {
  await page.goto('/')
  await fillBasic(page)
  const sheet = page.locator('#preview .sheet')
  await expect(sheet).toContainText('株式会社サンプル 御中')
  await expect(sheet).toContainText('登録番号: T1234567890123')
  await expect(sheet).toContainText('ご請求金額: ¥110,000（税込）')
  await expect(sheet).toContainText('10%対象 消費税額')
})

test('全角数字で入力しても計算できる', async ({ page }) => {
  await page.goto('/')
  await fillBasic(page)
  await page.fill('.i-price', '２０，０００')
  await expect(page.locator('#preview .sheet')).toContainText('ご請求金額: ¥22,000（税込）')
})

test('軽減税率8%の明細に※が付き、税率別に集計される', async ({ page }) => {
  await page.goto('/')
  await fillBasic(page)
  await page.click('#addItem')
  await page.locator('.item').nth(1).locator('.i-desc').fill('お弁当')
  await page.locator('.item').nth(1).locator('.i-price').fill('1000')
  await page.locator('.item').nth(1).locator('.i-rate').selectOption('8')
  const sheet = page.locator('#preview .sheet')
  await expect(sheet).toContainText('お弁当 ※')
  await expect(sheet).toContainText('8%対象 消費税額')
  await expect(sheet).toContainText('ご請求金額: ¥111,080（税込）')
})

test('CSVはBOM付きUTF-8で、ファイル名は英数字のみ', async ({ page }) => {
  await page.goto('/')
  await fillBasic(page)
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#csv')])
  expect(dl.suggestedFilename()).toMatch(/^[A-Za-z0-9_.-]+$/)
  const buf = fs.readFileSync((await dl.path())!)
  expect([...buf.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf])
  expect(buf.toString('utf-8')).toContain('ロゴデザイン制作')
})

test('保存した請求書がリロード後も残り、開き直せる', async ({ page }) => {
  await page.goto('/')
  await fillBasic(page)
  await page.click('#save')
  await expect(page.locator('#status')).toContainText('保存しました')
  await page.reload()
  await expect(page.locator('#saved li')).toContainText('株式会社サンプル')
  await expect(page.locator('#issuerName')).toHaveValue('山田デザイン')
  await page.click('#newInv')
  await expect(page.locator('#clientName')).toHaveValue('')
  await page.click('#saved button[data-action="open"]')
  await expect(page.locator('#clientName')).toHaveValue('株式会社サンプル')
})

test('JSONバックアップを書き出し、削除後に復元できる', async ({ page }) => {
  await page.goto('/')
  await fillBasic(page)
  await page.click('#save')
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#exportJson')])
  const path = (await dl.path())!
  const text = fs.readFileSync(path, 'utf-8')
  expect(text).toContain('株式会社サンプル')
  page.once('dialog', (d) => d.accept())
  await page.click('#saved button[data-action="delete"]')
  await expect(page.locator('#saved')).toContainText('保存済みの請求書はありません')
  await page.setInputFiles('#importJson', path)
  await expect(page.locator('#saved li')).toContainText('株式会社サンプル')
})
