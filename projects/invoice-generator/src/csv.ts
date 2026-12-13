import type { Invoice } from './types'
import { lineAmount, totalsOf } from './calc'

const UTF8_BOM = '﻿'

function esc(value: string): string {
  // CSVインジェクション対策: 先頭が = + - @ の文字列は先頭にアポストロフィを付ける
  let v = value
  if (/^[=+@]/.test(v)) v = "'" + v
  if (/[",\r\n]/.test(v)) return '"' + v.replace(/"/g, '""') + '"'
  return v
}

export function buildInvoiceCsv(inv: Invoice): string {
  const header = ['請求書番号', '発行日', '請求先', '品名', '数量', '単価(円)', '税率(%)', '金額(円)']
  const rows = inv.items.map((it) => [
    inv.number,
    inv.issueDate,
    inv.clientName,
    it.description,
    String(it.quantity),
    String(it.unitPrice),
    String(it.taxRate),
    String(lineAmount(it, inv.rounding)),
  ])
  const t = totalsOf(inv)
  rows.push([])
  for (const r of t.byRate) {
    rows.push(['', '', '', `${r.rate}%対象 税抜合計`, '', '', String(r.rate), String(r.subtotal)])
    rows.push(['', '', '', `${r.rate}%消費税額`, '', '', String(r.rate), String(r.tax)])
  }
  rows.push(['', '', '', '合計(税込)', '', '', '', String(t.total)])
  if (inv.withholding) rows.push(['', '', '', '源泉徴収税額', '', '', '', String(t.withholding)])
  rows.push(['', '', '', '請求金額', '', '', '', String(t.payable)])
  return UTF8_BOM + [header, ...rows].map((c) => c.map(esc).join(',')).join('\r\n') + '\r\n'
}

export function buildInvoiceCsvBlob(inv: Invoice): Blob {
  return new Blob([buildInvoiceCsv(inv)], { type: 'text/csv;charset=utf-8' })
}

/** ダウンロードファイル名は英数字のみ */
export function safeFileName(base: string, ext: string, date: string): string {
  const b = base.replace(/[^A-Za-z0-9_-]/g, '') || 'invoice'
  return `invoice-${b}-${date}.${ext}`
}
