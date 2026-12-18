import { calculate } from './calc'
import type { Invoice } from './storage'

const UTF8_BOM = '\uFEFF'

/** スプレッドシートで数式として解釈されうる先頭文字を無害化し、必要なら引用符で囲む */
export function escapeCsvField(value: string): string {
  let v = value
  if (/^[=+\-@\t\r]/.test(v)) v = "'" + v
  if (/[",\r\n]/.test(v)) v = '"' + v.replace(/"/g, '""') + '"'
  return v
}

export function buildInvoicesCsv(invoices: Invoice[]): string {
  const header = [
    '請求書番号',
    '発行日',
    '支払期限',
    '請求先',
    '件名',
    '税抜合計(円)',
    '消費税10%(円)',
    '消費税8%(円)',
    '税込合計(円)',
    '源泉徴収税額(円)',
    '請求額(円)',
  ]
  const rows = invoices.map((inv) => {
    const r = calculate(inv)
    const tax = (rate: number) => r.groups.find((g) => g.taxRate === rate)?.taxAmount ?? 0
    return [
      inv.number,
      inv.issueDate,
      inv.dueDate,
      inv.clientName,
      inv.subject,
      String(r.subtotalExcl),
      String(tax(10)),
      String(tax(8)),
      String(r.total),
      String(r.withholdingTax),
      String(r.billedAmount),
    ]
  })
  const lines = [header, ...rows].map((cols) => cols.map(escapeCsvField).join(','))
  return UTF8_BOM + lines.join('\r\n') + '\r\n'
}

export function buildInvoicesCsvBlob(invoices: Invoice[]): Blob {
  return new Blob([buildInvoicesCsv(invoices)], { type: 'text/csv;charset=utf-8' })
}

export function csvDownloadFileName(date: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `invoice-list-${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}.csv`
}
