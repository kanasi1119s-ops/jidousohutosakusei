import { calcTotals, type Invoice } from './invoice'

const UTF8_BOM = '﻿'

/** Excel 等での数式実行（CSVインジェクション）を防ぐため、先頭が = + - @ タブ 改行 の文字列には ' を付ける。 */
export function sanitizeCsvText(value: string): string {
  return /^[=+\-@\t\r]/.test(value) ? "'" + value : value
}

function escapeCsvField(value: string): string {
  return /[",\r\n]/.test(value) ? '"' + value.replace(/"/g, '""') + '"' : value
}

export function buildInvoicesCsv(invoices: Invoice[]): string {
  const header = ['請求書番号', '発行日', '支払期限', '宛名', '税抜合計(円)', '消費税(円)', '税込合計(円)', '10%対象(税抜)', '8%対象(税抜)', '非課税等(税抜)']
  const rows = invoices.map((inv) => {
    const t = calcTotals(inv.items, inv.rounding)
    const sub = (rate: number) => String(t.byRate.find((r) => r.rate === rate)?.subtotal ?? 0)
    return [
      sanitizeCsvText(inv.number),
      inv.issueDate,
      inv.dueDate,
      sanitizeCsvText(inv.customer),
      String(t.subtotal),
      String(t.tax),
      String(t.total),
      sub(10),
      sub(8),
      sub(0),
    ]
  })
  return UTF8_BOM + [header, ...rows].map((cols) => cols.map(escapeCsvField).join(',')).join('\r\n') + '\r\n'
}

export function buildInvoicesCsvBlob(invoices: Invoice[]): Blob {
  return new Blob([buildInvoicesCsv(invoices)], { type: 'text/csv;charset=utf-8' })
}
