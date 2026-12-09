import { test, expect } from '@playwright/test'
import fs from 'node:fs'

test('不正な入力でエラーメッセージが表示される', async ({ page }) => {
  await page.goto('/')
  await page.fill('#salary', 'abc')
  await page.click('#limit-form button[type="submit"]')
  await expect(page.locator('#limit-errors')).toContainText('給与収入')
  await page.fill('#salary', '30000000')
  await page.click('#limit-form button[type="submit"]')
  await expect(page.locator('#limit-errors')).toContainText('2,000万円以下')
})

test('空の寄附入力でエラーが出て記録されない', async ({ page }) => {
  await page.goto('/')
  await page.click('#dn-add')
  await expect(page.locator('#dn-errors')).toContainText('自治体名')
  await expect(page.locator('#dn-body tr')).toHaveCount(0)
})

test('二重クリックしても記録は1件ずつ（入力クリア後の再押下は拒否）', async ({ page }) => {
  await page.goto('/')
  await page.fill('#dn-name', 'A市')
  await page.fill('#dn-amount', '1000')
  await page.dblclick('#dn-add')
  await expect(page.locator('#dn-body tr')).toHaveCount(1)
})

test('6自治体のワンストップで警告、上限超過で警告が出る', async ({ page }) => {
  await page.goto('/')
  await page.fill('#salary', '3000000')
  await page.click('#limit-form button[type="submit"]')
  for (const n of ['A', 'B', 'C', 'D', 'E', 'F']) {
    await page.fill('#dn-name', n + '市')
    await page.fill('#dn-amount', '10000')
    await page.click('#dn-add')
  }
  await expect(page.locator('#manage-warn')).toContainText('5自治体を超えています')
  await expect(page.locator('#manage-warn')).toContainText('上限の目安を超えています')
})

test('XSS文字列は文字として表示され実行されない', async ({ page }) => {
  await page.goto('/')
  let dialog = false
  page.on('dialog', () => (dialog = true))
  await page.fill('#dn-name', '<img src=x onerror=alert(1)>')
  await page.fill('#dn-amount', '1000')
  await page.click('#dn-add')
  await expect(page.locator('#dn-body')).toContainText('<img src=x onerror=alert(1)>')
  expect(dialog).toBe(false)
  expect(await page.locator('#dn-body img').count()).toBe(0)
})

test('数式になりうる自治体名はCSVで無害化される', async ({ page }) => {
  await page.goto('/')
  await page.fill('#dn-name', '=HYPERLINK("x")')
  await page.fill('#dn-amount', '1000')
  await page.click('#dn-add')
  const dl = page.waitForEvent('download')
  await page.click('#export-csv')
  const text = fs.readFileSync((await (await dl).path())!, 'utf-8')
  expect(text).toContain(`"'=HYPERLINK(""x"")"`)
})

test('壊れたJSONのインポートはエラー表示で既存データを保持', async ({ page }) => {
  await page.goto('/')
  await page.fill('#dn-name', '残るデータ')
  await page.fill('#dn-amount', '1000')
  await page.click('#dn-add')
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('#import-json')])
  await chooser.setFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{not json') })
  await expect(page.locator('#io-msg')).toContainText('JSONとして読み込めません')
  await expect(page.locator('#dn-body')).toContainText('残るデータ')
})

test('他の年の記録は集計対象外である旨が表示される', async ({ page }) => {
  await page.goto('/')
  await page.fill('#dn-date', '2020-05-01')
  await page.fill('#dn-name', '昔の寄附')
  await page.fill('#dn-amount', '1000')
  await page.click('#dn-add')
  await expect(page.locator('#manage-warn')).toContainText('集計には含まれません')
})

test('オフラインでもリロード後に動作する（Service Worker）', async ({ page, context }) => {
  await page.goto('/')
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await page.reload()
  await context.setOffline(true)
  await page.reload()
  await expect(page.locator('h1')).toHaveText('ふるさと納税 上限額ミニ管理')
  await page.fill('#salary', '5000000')
  await page.click('#limit-form button[type="submit"]')
  await expect(page.locator('#limit-yen')).toContainText('円')
  await context.setOffline(false)
})

test('外部ドメインへのリクエストが発生しない', async ({ page }) => {
  const external: string[] = []
  page.on('request', (r) => {
    const u = new URL(r.url())
    if (u.hostname !== '127.0.0.1') external.push(r.url())
  })
  await page.goto('/')
  await page.click('#limit-form button[type="submit"]')
  expect(external).toEqual([])
})
