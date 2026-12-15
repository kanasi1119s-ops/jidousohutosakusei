import { computeDocument, formatQty } from './calc'
import { normalizeNumberText } from './normalize'
import type { DocState, DocType, LineItem, TaxRate } from './types'
import { newId } from './storage'

const UTF8_BOM = '\uFEFF'

export const DOC_TYPE_LABEL: Record<DocType, string> = {
  invoice: '請求書',
  quote: '見積書',
  delivery: '納品書',
}
const DOC_TYPE_FILE: Record<DocType, string> = {
  invoice: 'invoice',
  quote: 'quote',
  delivery: 'delivery-note',
}

function escapeCsvField(value: string): string {
  // 先頭が = + - @ の文字列は表計算ソフトで数式として解釈されるため、アポストロフィで無害化する
  let v = value
  if (/^[=+@]/.test(v) || (/^-/.test(v) && !/^-\d+(\.\d+)?$/.test(v))) v = "'" + v
  if (/[",\r\n]/.test(v)) return '"' + v.replace(/"/g, '""') + '"'
  return v
}

export function buildItemsCsv(doc: DocState): string {
  const c = computeDocument(doc)
  const header = ['書類種別', '書類番号', '発行日', '品名', '数量', '単価(円)', '税率(%)', '金額(円)']
  const rows = c.lines.map((l) => [
    DOC_TYPE_LABEL[doc.docType],
    doc.number,
    doc.issueDate,
    l.name,
    formatQty(l.qtyCenti).replace(/,/g, ''),
    String(l.unitPrice),
    String(l.taxRate),
    String(l.amount),
  ])
  const lines = [header, ...rows].map((cols) => cols.map(escapeCsvField).join(','))
  return UTF8_BOM + lines.join('\r\n') + '\r\n'
}

export function buildItemsCsvBlob(doc: DocState): Blob {
  return new Blob([buildItemsCsv(doc)], { type: 'text/csv;charset=utf-8' })
}

/** ダウンロードファイル名は英数字・ハイフンのみ（文字化け防止） */
export function safeFileName(doc: DocState, ext: string): string {
  const num = doc.number.replace(/[^A-Za-z0-9_-]/g, '').replace(/^[-_]+|[-_]+$/g, '').slice(0, 40)
  const date = /^\d{4}-\d{2}-\d{2}$/.test(doc.issueDate) ? doc.issueDate : 'undated'
  return `${DOC_TYPE_FILE[doc.docType]}-${date}${num ? '-' + num : ''}.${ext}`
}

export function parseCsvRows(text: string): string[][] {
  const t = text.replace(/^\uFEFF/, '')
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let inQuotes = false
  for (let i = 0; i < t.length; i++) {
    const ch = t[i]
    if (inQuotes) {
      if (ch === '"') {
        if (t[i + 1] === '"') {
          field += '"'
          i++
        } else inQuotes = false
      } else field += ch
    } else if (ch === '"') inQuotes = true
    else if (ch === ',') {
      row.push(field)
      field = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && t[i + 1] === '\n') i++
      row.push(field)
      field = ''
      if (row.some((f) => f !== '')) rows.push(row)
      row = []
    } else field += ch
  }
  row.push(field)
  if (row.some((f) => f !== '')) rows.push(row)
  return rows
}

/** 明細CSVを取り込む。列: 品名,数量,単価,税率(10/8/0)。先頭行に「品名」があればヘッダーとして読み飛ばす */
export function parseItemsCsv(text: string): LineItem[] {
  const rows = parseCsvRows(text)
  if (rows.length === 0) throw new Error('CSVに行がありません。')
  // 本アプリが出力した形式（先頭列が書類種別）にも対応
  const header = rows[0]
  const exported = header[0] === '書類種別'
  const nameCol = exported ? 3 : 0
  const body = header.some((h) => h.trim() === '品名') ? rows.slice(1) : rows
  const items: LineItem[] = []
  for (const r of body.slice(0, 200)) {
    const get = (k: number) => (r[nameCol + k] ?? '').replace(/^'/, '').trim()
    const rate = normalizeNumberText(get(3))
    const taxRate: TaxRate = rate === '8' ? '8' : rate === '0' ? '0' : '10'
    items.push({ id: newId(), name: get(0), qty: get(1) || '1', unitPrice: get(2), taxRate })
  }
  if (items.length === 0) throw new Error('取り込める明細がありません。')
  return items
}
