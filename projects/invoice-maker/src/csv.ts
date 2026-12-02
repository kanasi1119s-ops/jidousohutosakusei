import type { Invoice } from './model'
import { calcInvoice } from './tax'

const UTF8_BOM = '﻿'

export function escapeCsvField(value: string): string {
  // CSV/数式インジェクション対策: 先頭が = + - @ の文字列セルは ' を付けて無効化（数値は対象外）
  let v = value
  if (/^[=+@]/.test(v) || (/^-/.test(v) && !/^-\d+(\.\d+)?$/.test(v))) v = "'" + v
  if (/[",\r\n]/.test(v)) return '"' + v.replace(/"/g, '""') + '"'
  return v
}

export function buildInvoiceCsv(inv: Invoice): string {
  const totals = calcInvoice(inv.items, inv.priceMode, inv.rounding)
  const header = ['請求書番号', '発行日', '請求先', '品名', '数量', '単価(円)', '税率(%)', '金額(円)']
  const rows = inv.items.map((it, i) => [
    inv.number,
    inv.issueDate,
    inv.customerName,
    it.description,
    String(it.qty),
    String(it.unitPrice),
    String(it.rate),
    String(totals.lineAmounts[i]),
  ])
  const summary = [
    ['', '', '', '', '', '', '税抜合計', String(totals.subtotal)],
    ['', '', '', '', '', '', '消費税合計', String(totals.tax)],
    ['', '', '', '', '', '', '税込合計', String(totals.total)],
  ]
  const lines = [header, ...rows, ...summary].map((cols) => cols.map(escapeCsvField).join(','))
  return UTF8_BOM + lines.join('\r\n') + '\r\n'
}

export function invoiceCsvBlob(inv: Invoice): Blob {
  return new Blob([buildInvoiceCsv(inv)], { type: 'text/csv;charset=utf-8' })
}

export function safeFileStem(raw: string): string {
  const s = raw.normalize('NFKC').replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '')
  return s || 'invoice'
}

export function csvFileName(inv: Invoice): string {
  return `${safeFileStem(inv.number)}-${inv.issueDate || 'draft'}.csv`
}
