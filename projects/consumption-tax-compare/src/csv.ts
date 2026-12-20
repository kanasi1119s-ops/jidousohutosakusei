import type { CompareResult } from './calc'

const UTF8_BOM = '\uFEFF'

function escapeCsvField(value: string): string {
  // 数式インジェクション対策: 先頭が = + - @ の文字列は先頭に ' を付与（数値は対象外）
  let v = value
  if (/^[=+@]/.test(v) || (/^-/.test(v) && !/^-\d+$/.test(v))) v = "'" + v
  if (/[",\r\n]/.test(v)) return '"' + v.replace(/"/g, '""') + '"'
  return v
}

export function buildCompareCsv(result: CompareResult): string {
  const header = ['方式', '適用可否', '国税(円)', '地方消費税(円)', '納付税額合計(円)', '最安']
  const rows = result.methods.map((m) => [
    m.label,
    m.eligible ? '適用可' : '適用不可',
    String(m.nationalYen),
    String(m.localYen),
    String(m.totalYen),
    m.id === result.cheapestId ? '○' : '',
  ])
  const lines = [header, ...rows].map((cols) => cols.map(escapeCsvField).join(','))
  return UTF8_BOM + lines.join('\r\n') + '\r\n'
}

export function buildCompareCsvBlob(result: CompareResult): Blob {
  return new Blob([buildCompareCsv(result)], { type: 'text/csv;charset=utf-8' })
}

export function csvDownloadFileName(date: Date = new Date()): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `consumption-tax-compare-${y}-${m}-${d}.csv`
}
