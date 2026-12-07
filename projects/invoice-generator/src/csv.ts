import { computeTotals } from './calc'
import type { Invoice } from './model'

const UTF8_BOM = '﻿'

export function escapeCsvField(value: string): string {
  // CSVインジェクション対策: 先頭が = + - @ の文字列は ' を前置する（数値の負数は対象外）
  let v = value
  if (/^[=+@]/.test(v) || (/^-/.test(v) && !/^-\d+(\.\d+)?$/.test(v))) v = "'" + v
  if (/[",\r\n]/.test(v)) return '"' + v.replace(/"/g, '""') + '"'
  return v
}

function toCsv(rows: string[][]): string {
  return UTF8_BOM + rows.map((cols) => cols.map(escapeCsvField).join(',')).join('\r\n') + '\r\n'
}

export function buildInvoiceCsv(inv: Invoice): string {
  const t = computeTotals(inv.items, inv.priceMode, inv.rounding)
  const rows: string[][] = [
    ['請求書番号', inv.invoiceNumber, '請求日', inv.issueDate, '請求先', inv.clientName + inv.honorific],
    [],
    ['品名', '数量', '単価(円)', '税率(%)', '金額(円)'],
    ...inv.items.map((it, i) => [
      it.description,
      String(it.quantity),
      String(it.unitPriceYen),
      String(it.taxRate),
      String(t.lineAmounts[i]),
    ]),
    [],
    ['税率区分', '税抜対価(円)', '消費税額(円)', '税込合計(円)'],
    ...t.byRate.map((r) => [`${r.rate}%対象`, String(r.subtotalYen), String(r.taxYen), String(r.totalYen)]),
    ['合計', String(t.subtotalYen), String(t.taxYen), String(t.totalYen)],
  ]
  return toCsv(rows)
}

export function buildInvoiceListCsv(invoices: Invoice[]): string {
  const rows: string[][] = [
    ['請求書番号', '請求日', '支払期限', '請求先', '税抜合計(円)', '消費税額(円)', '税込合計(円)'],
    ...invoices.map((inv) => {
      const t = computeTotals(inv.items, inv.priceMode, inv.rounding)
      return [
        inv.invoiceNumber,
        inv.issueDate,
        inv.dueDate,
        inv.clientName + inv.honorific,
        String(t.subtotalYen),
        String(t.taxYen),
        String(t.totalYen),
      ]
    }),
  ]
  return toCsv(rows)
}

export function csvBlob(text: string): Blob {
  return new Blob([text], { type: 'text/csv;charset=utf-8' })
}

/** ダウンロードファイル名は英数字のみ。請求書番号は英数字以外を除去する。 */
export function safeFileStem(invoiceNumber: string): string {
  const s = invoiceNumber.replace(/[^A-Za-z0-9_-]/g, '')
  return s || 'draft'
}

export function csvFileName(kind: 'invoice' | 'list', stem: string, date: string): string {
  return kind === 'invoice' ? `invoice-${stem}-${date}.csv` : `invoice-list-${date}.csv`
}
