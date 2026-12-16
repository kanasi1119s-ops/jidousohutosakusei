import { RATES, formatYen } from './calc'
import type { Invoice, InvoiceTotals } from './types'

const UTF8_BOM = '﻿'

function esc(value: string): string {
  // 数式インジェクション対策（Excelで =,+,-,@ 始まりを式として解釈させない）
  const safe = /^[=+@]/.test(value) ? `'${value}` : value
  return /[",\r\n]/.test(safe) ? '"' + safe.replace(/"/g, '""') + '"' : safe
}

export function buildItemsCsv(inv: Invoice, totals: InvoiceTotals): string {
  const header = ['品名', '数量', '単位', '単価(円)', '税率', '金額(税抜・円)']
  const rows = inv.items.map((it, i) => [
    it.name,
    String(it.qty),
    it.unit,
    String(it.unitPrice),
    it.taxRate === 0 ? '非課税' : `${it.taxRate}%`,
    String(totals.lineAmounts[i]),
  ])
  const summary: string[][] = []
  for (const r of RATES) {
    const t = totals.byRate.find((x) => x.rate === r)
    if (t && t.subtotal !== 0) {
      summary.push([r === 0 ? '非課税 合計' : `${r}%対象 合計`, '', '', '', '', String(t.subtotal)])
      if (r !== 0) summary.push([`${r}%消費税`, '', '', '', '', String(t.tax)])
    }
  }
  summary.push(['合計(税込)', '', '', '', '', String(totals.total)])
  const lines = [header, ...rows, ...summary].map((c) => c.map(esc).join(','))
  return UTF8_BOM + lines.join('\r\n') + '\r\n'
}

export function buildItemsCsvBlob(inv: Invoice, totals: InvoiceTotals): Blob {
  return new Blob([buildItemsCsv(inv, totals)], { type: 'text/csv;charset=utf-8' })
}

export function safeFileName(prefix: string, ext: string, date: Date = new Date()): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${prefix}-${y}-${m}-${d}.${ext}`
}

export { formatYen }
