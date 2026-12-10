import { lineAmount } from './calc'
import type { Invoice } from './model'

const UTF8_BOM = '﻿'

function esc(v: string): string {
  // 数式インジェクション対策（先頭が = + - @ の場合は ' を付与）。数値列は対象外。
  const safe = /^[=+@]/.test(v) ? "'" + v : v
  return /[",\r\n]/.test(safe) ? '"' + safe.replace(/"/g, '""') + '"' : safe
}

export function buildItemsCsv(inv: Invoice): string {
  const header = ['品名', '数量', '単価(円)', '税率(%)', '金額(円)']
  const rows = inv.items.map((i) => [
    esc(i.name), String(i.qty), String(i.unitPrice), String(i.rate), String(lineAmount(i)),
  ])
  return UTF8_BOM + [header, ...rows].map((r) => r.join(',')).join('\r\n') + '\r\n'
}

export function csvFileName(inv: Invoice): string {
  const no = inv.invoiceNo.replace(/[^A-Za-z0-9_-]/g, '') || 'invoice'
  return `invoice-items-${no}.csv`
}

export function jsonFileName(inv: Invoice): string {
  const no = inv.invoiceNo.replace(/[^A-Za-z0-9_-]/g, '') || 'invoice'
  return `invoice-${no}.json`
}
