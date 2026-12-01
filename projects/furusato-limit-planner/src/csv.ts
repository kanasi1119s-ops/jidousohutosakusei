import type { Donation } from './donations'

const UTF8_BOM = '﻿'

export function escapeCsvField(value: string): string {
  // 数式インジェクション対策: 先頭が = + - @ の文字列は ' を前置する
  const safe = /^[=+\-@]/.test(value) ? "'" + value : value
  if (/[",\r\n]/.test(safe)) return '"' + safe.replace(/"/g, '""') + '"'
  return safe
}

export function buildDonationsCsv(list: Donation[]): string {
  const header = ['寄附日', '自治体名', '寄附金額(円)', '申請方法']
  const rows = list.map((d) => [
    d.date,
    d.municipality,
    String(d.amountYen),
    d.method === 'onestop' ? 'ワンストップ特例' : '確定申告',
  ])
  const lines = [header, ...rows].map((cols) => cols.map(escapeCsvField).join(','))
  return UTF8_BOM + lines.join('\r\n') + '\r\n'
}

export function buildDonationsCsvBlob(list: Donation[]): Blob {
  return new Blob([buildDonationsCsv(list)], { type: 'text/csv;charset=utf-8' })
}

export function csvDownloadFileName(date: Date = new Date()): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `furusato-donations-${y}-${m}-${d}.csv`
}
