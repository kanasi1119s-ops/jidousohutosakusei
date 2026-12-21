import { computeTotals } from './calc'
import type { Invoice } from './model'

const UTF8_BOM = '\uFEFF'

export function escapeCsvField(value: string): string {
  // CSVインジェクション対策: 先頭が = + - @ タブ の文字列は ' を前置して数式として解釈させない
  let v = value
  if (/^[=+\-@\t\r]/.test(v)) v = "'" + v
  if (/[",\r\n]/.test(v)) return '"' + v.replace(/"/g, '""') + '"'
  return v
}

export function buildInvoiceListCsv(invoices: Invoice[]): string {
  const header = ['請求書番号', '発行日', '支払期限', '宛名', '税抜合計(円)', '消費税(円)', '源泉徴収(円)', '請求額(円)']
  const rows = invoices.map((inv) => {
    const t = computeTotals(inv.items, inv.rounding, inv.withholding)
    return [
      inv.number,
      inv.issueDate,
      inv.dueDate,
      inv.clientName,
      String(t.subtotalYen),
      String(t.taxYen),
      String(t.withholdingYen),
      String(t.payableYen),
    ]
  })
  const lines = [header, ...rows].map((cols) => cols.map(escapeCsvField).join(','))
  return UTF8_BOM + lines.join('\r\n') + '\r\n'
}

export function csvBlob(text: string): Blob {
  return new Blob([text], { type: 'text/csv;charset=utf-8' })
}

export function stripBom(text: string): string {
  return text.replace(/^\uFEFF/, '')
}

export function datedFileName(prefix: string, ext: string, date: Date = new Date()): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${prefix}-${y}-${m}-${d}.${ext}`
}
