import type { CompareResult } from './calc'

const UTF8_BOM = '﻿'

function esc(v: string): string {
  return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v
}

export function buildResultsCsv(result: CompareResult, year: number): string {
  const header = ['申告年', '方式', '適用可否', '推奨', '国税(円)', '地方消費税(円)', '納付(還付)額合計(円)', '備考']
  const rows = result.methods.map((m) => [
    String(year),
    m.label,
    m.eligible ? '可' : '不可',
    result.recommended === m.id ? '★' : '',
    String(m.nationalYen),
    String(m.localYen),
    String(m.totalYen),
    m.reason,
  ])
  return UTF8_BOM + [header, ...rows].map((r) => r.map(esc).join(',')).join('\r\n') + '\r\n'
}

export function buildResultsCsvBlob(result: CompareResult, year: number): Blob {
  return new Blob([buildResultsCsv(result, year)], { type: 'text/csv;charset=utf-8' })
}

export function csvDownloadFileName(date: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `consumption-tax-compare-${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}.csv`
}
