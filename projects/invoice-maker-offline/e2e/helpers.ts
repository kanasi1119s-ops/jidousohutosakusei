import type { Page } from '@playwright/test'

export async function fillItem(page: Page, row: number, name: string, qty: string, price: string, rate = '10') {
  const r = page.locator('#items-body tr').nth(row)
  await r.locator('.it-name').fill(name)
  await r.locator('.it-qty').fill(qty)
  await r.locator('.it-price').fill(price)
  await r.locator('.it-rate').selectOption(rate)
}
