import type { SimResult } from './calc'

const UTF8_BOM = '﻿'

export function buildCsv(result: SimResult): string {
  const header = ['経過年数', '累計元本(円)', '年末評価額(円)', '運用益(円)']
  const rows = result.rows.map((r) => [
    String(r.year),
    String(Math.round(r.principalYen)),
    String(Math.round(r.valueYen)),
    String(Math.round(r.gainYen)),
  ])
  return UTF8_BOM + [header, ...rows].map((c) => c.join(',')).join('\r\n') + '\r\n'
}

export function buildCsvBlob(result: SimResult): Blob {
  return new Blob([buildCsv(result)], { type: 'text/csv;charset=utf-8' })
}

export function csvFileName(date: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `nisa-simulation-${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}.csv`
}
