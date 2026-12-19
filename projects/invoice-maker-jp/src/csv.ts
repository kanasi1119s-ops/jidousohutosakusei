import { calcTotals } from './calc'
import type { Invoice } from './model'
import { ymd } from './storage'

const UTF8_BOM = '\uFEFF'

// 表計算ソフトでの数式実行（CSVインジェクション）を防ぐため、文字列項目の先頭が = + - @ の場合は ' を付ける
function field(value: string): string {
  let v = value
  if (/^[=+\-@\t\r]/.test(v)) v = "'" + v
  if (/[",\r\n]/.test(v)) v = '"' + v.replace(/"/g, '""') + '"'
  return v
}

export function buildInvoicesCsv(invoices: Invoice[]): string {
  const header = [
    '請求番号', '請求日', '支払期限', '取引先',
    '10%対象(税抜)', '10%消費税', '8%対象(税抜)', '8%消費税', '非課税・不課税', '税込合計(円)',
  ]
  const rows = invoices.map((inv) => {
    const t = calcTotals(inv.lines, inv.rounding)
    const r = (rate: number) => t.byRate.find((x) => x.taxRate === rate)!
    return [
      field(inv.number), inv.issueDate, inv.dueDate, field(inv.clientName),
      String(r(10).subtotalYen), String(r(10).taxYen),
      String(r(8).subtotalYen), String(r(8).taxYen),
      String(r(0).subtotalYen), String(t.totalYen),
    ]
  })
  return UTF8_BOM + [header, ...rows].map((c) => c.join(',')).join('\r\n') + '\r\n'
}

export function buildInvoicesCsvBlob(invoices: Invoice[]): Blob {
  return new Blob([buildInvoicesCsv(invoices)], { type: 'text/csv;charset=utf-8' })
}

export function csvFileName(date: Date = new Date()): string {
  return `invoice-list-${ymd(date)}.csv`
}
