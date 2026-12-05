import { calcTotals, RATE_LABEL, type Invoice } from './invoice'

const UTF8_BOM = '﻿'

function esc(value: string): string {
  // CSVインジェクション対策: 先頭が = + - @ の文字列は ' を付けて数式化を防ぐ
  const v = /^[=+\-@\t\r]/.test(value) ? "'" + value : value
  return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v
}

export function buildInvoiceCsv(inv: Invoice): string {
  const t = calcTotals(inv)
  const rows: string[][] = [
    ['請求書番号', inv.number],
    ['発行日', inv.issueDate],
    ['請求先', inv.clientName],
    ['発行者', inv.issuer.name],
    ['登録番号', inv.issuer.registrationNumber],
    [],
    ['品名', '数量', '単価(円)', '税率', '金額(円)'],
    ...inv.items.map((it, i) => [it.name, String(it.qty), String(it.unitPriceYen), RATE_LABEL[it.taxRate], String(t.lines[i])]),
    [],
    ['税率区分', '税抜合計(円)', '消費税額(円)', '税込合計(円)'],
    ...t.byRate.map((r) => [RATE_LABEL[r.rate], String(r.netYen), String(r.taxYen), String(r.grossYen)]),
    [],
    ['合計(税込)', String(t.grossYen)],
    ['源泉徴収税額', String(t.withholdingYen)],
    ['ご請求額', String(t.payableYen)],
  ]
  return UTF8_BOM + rows.map((r) => r.map(esc).join(',')).join('\r\n') + '\r\n'
}

export function csvBlob(text: string): Blob {
  return new Blob([text], { type: 'text/csv;charset=utf-8' })
}

/** ダウンロードファイル名は英数字・ハイフン・アンダースコアのみ */
export function safeFileName(base: string, ext: string, date: string): string {
  const b = base.normalize('NFKC').replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '')
  return `invoice-${b || 'draft'}-${date.replace(/[^0-9-]/g, '') || 'nodate'}.${ext}`
}
