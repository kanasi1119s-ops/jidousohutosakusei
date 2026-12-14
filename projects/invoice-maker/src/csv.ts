import { computeTotals, lineAmount, type Invoice } from './calc'

const UTF8_BOM = '﻿'

function esc(value: string): string {
  // CSVインジェクション対策: 式として解釈され得る先頭文字の前にアポストロフィを付与
  let v = value
  if (/^[=+\-@\t\r]/.test(v)) v = "'" + v
  return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v
}

export function buildInvoiceCsv(inv: Invoice): string {
  const t = computeTotals(inv)
  const rows: string[][] = [
    ['請求書番号', inv.invoiceNumber],
    ['発行日', inv.issueDate],
    ['取引年月日', inv.transactionDate],
    ['請求先', inv.clientName],
    ['発行者', inv.issuerName],
    ['登録番号', inv.registrationNumber],
    [],
    ['品名', '数量', '単価(円)', '税率', '金額(円)'],
    ...inv.items.map((i) => [i.name, String(i.quantity), String(i.unitPrice), i.rate === 0 ? '対象外' : i.rate + '%', String(lineAmount(i))]),
    [],
    ['税率区分', '対価の合計(円)', '消費税額(円)'],
    ...t.byRate.map((r) => [r.rate === 0 ? '対象外' : r.rate + '%', String(r.subtotal), String(r.tax)]),
    ['請求額(税込)', String(t.grandTotal)],
  ]
  return UTF8_BOM + rows.map((r) => r.map(esc).join(',')).join('\r\n') + '\r\n'
}

export function buildInvoiceCsvBlob(inv: Invoice): Blob {
  return new Blob([buildInvoiceCsv(inv)], { type: 'text/csv;charset=utf-8' })
}

/** ダウンロードファイル名は英数字・ハイフン・アンダースコアのみ（日本語は除去） */
export function safeFileName(invoiceNumber: string, date: string, ext: string): string {
  const num = invoiceNumber.replace(/[^A-Za-z0-9_-]/g, '').replace(/^[-_]+|[-_]+$/g, '')
  const d = /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : 'undated'
  return `invoice-${num ? num + '-' : ''}${d}.${ext}`
}
