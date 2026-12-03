import type { Donation } from './donations'
import type { LimitResult } from './calc'

const UTF8_BOM = '﻿'

function esc(v: string): string {
  // 数式インジェクション対策: 先頭が = + - @ の文字列は先頭に ' を付ける
  const safe = /^[=+\-@]/.test(v) ? "'" + v : v
  return /[",\r\n]/.test(safe) ? '"' + safe.replace(/"/g, '""') + '"' : safe
}

export function buildDonationsCsv(donations: Donation[], result: LimitResult | null): string {
  const header = ['寄附日', '自治体名', '寄附額(円)', 'メモ', 'ワンストップ申請書送付']
  const sorted = [...donations].sort((a, b) => a.date.localeCompare(b.date))
  const rows = sorted.map((d) => [d.date, d.municipality, String(d.amountYen), d.note, d.oneStopSent ? '送付済' : '未送付'])
  const lines = [header, ...rows].map((c) => c.map(esc).join(','))
  if (result) {
    lines.push('')
    lines.push(['控除上限額の目安(円)', String(result.limitYen)].map(esc).join(','))
    lines.push(['余裕を見た目安(円)', String(result.safeLimitYen)].map(esc).join(','))
  }
  return UTF8_BOM + lines.join('\r\n') + '\r\n'
}

export function csvBlob(text: string): Blob {
  return new Blob([text], { type: 'text/csv;charset=utf-8' })
}

export function stripBom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
}

export function dateStamp(d: Date = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function csvFileName(d: Date = new Date()): string {
  return `furusato-donations-${dateStamp(d)}.csv`
}
