import { isValidDate, newId, normalizeMunicipality, type Donation } from './ledger'
import { parseYenInput } from './calc'

export const UTF8_BOM = '﻿'
const HEADER = ['日付', '自治体名', '寄附金額(円)', 'ワンストップ特例']

function escapeCsvField(value: string): string {
  // 数式インジェクション対策: 先頭が = + - @ の文字列は先頭に ' を付ける（自治体名のみが対象）
  const safe = /^[=+\-@]/.test(value) ? `'${value}` : value
  return /[",\r\n]/.test(safe) ? '"' + safe.replace(/"/g, '""') + '"' : safe
}

export function buildDonationsCsv(donations: Donation[]): string {
  const rows = donations.map((d) => [d.date, d.municipality, String(d.amountYen), d.oneStop ? 'あり' : 'なし'])
  const lines = [HEADER, ...rows].map((cols) => cols.map(escapeCsvField).join(','))
  return UTF8_BOM + lines.join('\r\n') + '\r\n'
}

export function buildDonationsCsvBlob(donations: Donation[]): Blob {
  return new Blob([buildDonationsCsv(donations)], { type: 'text/csv;charset=utf-8' })
}

export function csvFileName(date: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `furusato-donations-${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}.csv`
}

/** RFC4180 風のCSV解析（引用符・改行を含むフィールドに対応） */
export function parseCsv(text: string): string[][] {
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let inQuotes = false
  for (let i = 0; i < src.length; i++) {
    const c = src[i]
    if (inQuotes) {
      if (c === '"') {
        if (src[i + 1] === '"') {
          field += '"'
          i++
        } else inQuotes = false
      } else field += c
    } else if (c === '"') inQuotes = true
    else if (c === ',') {
      row.push(field)
      field = ''
    } else if (c === '\r' || c === '\n') {
      if (c === '\r' && src[i + 1] === '\n') i++
      row.push(field)
      field = ''
      if (row.some((f) => f !== '')) rows.push(row)
      row = []
    } else field += c
  }
  row.push(field)
  if (row.some((f) => f !== '')) rows.push(row)
  return rows
}

export function parseDonationsCsv(text: string): Donation[] {
  const rows = parseCsv(text)
  if (rows.length === 0) throw new Error('CSVが空です。')
  const header = rows[0].map((h) => h.trim())
  if (header[0] !== HEADER[0] || header[1] !== HEADER[1] || header[2] !== HEADER[2]) {
    throw new Error('CSVの見出しが不正です。このサイトで書き出したCSVを指定してください。')
  }
  if (rows.length > 5001) throw new Error('行数が多すぎます（5,000件まで）。')
  return rows.slice(1).map((r, i) => {
    const line = i + 2
    const date = (r[0] ?? '').trim()
    if (!isValidDate(date)) throw new Error(`${line}行目: 日付が不正です。`)
    const municipality = normalizeMunicipality((r[1] ?? '').replace(/^'(?=[=+\-@])/, ''))
    if (municipality === '' || municipality.length > 60) throw new Error(`${line}行目: 自治体名が不正です。`)
    const amount = parseYenInput(r[2] ?? '')
    if (amount === null || amount < 1000 || amount > 100_000_000) throw new Error(`${line}行目: 寄附金額が不正です。`)
    const flag = (r[3] ?? '').trim()
    return { id: newId(), date, municipality, amountYen: amount, oneStop: flag === 'あり' }
  })
}
