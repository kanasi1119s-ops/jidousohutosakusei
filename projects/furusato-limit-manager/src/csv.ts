import type { Donation } from './donations'
import { ymd } from './storage'

const UTF8_BOM = '﻿'

/** CSV/表計算ソフトでの数式実行を防ぐため、先頭が = + - @ のセルは ' を前置し、必要なら引用符で囲む */
export function escapeCsvField(value: string): string {
  let v = value
  if (/^[=+\-@\t\r]/.test(v)) v = "'" + v
  if (/[",\r\n]/.test(v)) v = '"' + v.replace(/"/g, '""') + '"'
  return v
}

export function buildDonationsCsv(donations: Donation[]): string {
  const header = ['寄附日', '自治体名', '寄附額(円)', '申請方法']
  const rows = [...donations]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((d) => [d.date, d.municipality, String(d.amountYen), d.method === 'onestop' ? 'ワンストップ特例' : '確定申告'])
  return UTF8_BOM + [header, ...rows].map((r) => r.map(escapeCsvField).join(',')).join('\r\n') + '\r\n'
}

export function buildDonationsCsvBlob(donations: Donation[]): Blob {
  return new Blob([buildDonationsCsv(donations)], { type: 'text/csv;charset=utf-8' })
}

export function csvDownloadFileName(date: Date = new Date()): string {
  return `furusato-donations-${ymd(date)}.csv`
}
