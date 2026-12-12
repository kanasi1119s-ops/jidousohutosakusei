import type { SimResult } from './calc'

const UTF8_BOM = '﻿'

export function buildCsv(r: SimResult): string {
  const header = ['年目', '元本(円)', '評価額(円)', '運用益(円)']
  const rows = r.rows.map((x) => [
    String(x.year),
    String(Math.round(x.principalYen)),
    String(Math.round(x.valueYen)),
    String(Math.round(x.gainYen)),
  ])
  return UTF8_BOM + [header, ...rows].map((c) => c.join(',')).join('\r\n') + '\r\n'
}

export function buildCsvBlob(r: SimResult): Blob {
  return new Blob([buildCsv(r)], { type: 'text/csv;charset=utf-8' })
}

export function csvFileName(d: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `nisa-simulation-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}.csv`
}
