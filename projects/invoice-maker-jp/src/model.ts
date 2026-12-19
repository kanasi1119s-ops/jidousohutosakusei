import { MAX_LINE_YEN, TAX_RATES, type Line, type Rounding, type TaxRate } from './calc'

export interface Issuer {
  name: string
  registrationNumber: string
  address: string
  contact: string
  bank: string
}

export interface Invoice {
  id: string
  number: string
  issueDate: string // YYYY-MM-DD
  dueDate: string
  clientName: string
  notes: string
  rounding: Rounding
  lines: Line[]
}

export interface AppData {
  version: 1
  issuer: Issuer
  invoices: Invoice[]
}

export const EMPTY_ISSUER: Issuer = { name: '', registrationNumber: '', address: '', contact: '', bank: '' }

const MAX_TEXT = 2000
const MAX_INVOICES = 5000
const MAX_LINES = 500

function str(v: unknown, field: string): string {
  if (typeof v !== 'string') throw new Error(`${field} が文字列ではありません`)
  if (v.length > MAX_TEXT) throw new Error(`${field} が長すぎます`)
  return v
}

function dateStr(v: unknown, field: string): string {
  const s = str(v, field)
  if (s !== '' && !/^\d{4}-\d{2}-\d{2}$/.test(s)) throw new Error(`${field} の日付形式が不正です`)
  return s
}

export function parseAppData(text: string): AppData {
  const raw = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    throw new Error('JSONとして読み込めませんでした')
  }
  if (typeof data !== 'object' || data === null) throw new Error('データ形式が不正です')
  const o = data as Record<string, unknown>
  if (o.version !== 1) throw new Error('未対応のバージョンです')
  const is = o.issuer as Record<string, unknown> | undefined
  if (typeof is !== 'object' || is === null) throw new Error('発行者情報がありません')
  const issuer: Issuer = {
    name: str(is.name, '発行者名'),
    registrationNumber: str(is.registrationNumber, '登録番号'),
    address: str(is.address, '住所'),
    contact: str(is.contact, '連絡先'),
    bank: str(is.bank, '振込先'),
  }
  if (!Array.isArray(o.invoices) || o.invoices.length > MAX_INVOICES) throw new Error('請求書データが不正です')
  const invoices: Invoice[] = o.invoices.map((r, i) => {
    const x = r as Record<string, unknown>
    if (typeof x !== 'object' || x === null) throw new Error(`請求書${i + 1}が不正です`)
    if (!Array.isArray(x.lines) || x.lines.length > MAX_LINES) throw new Error(`請求書${i + 1}の明細が不正です`)
    if (x.rounding !== 'floor' && x.rounding !== 'round' && x.rounding !== 'ceil')
      throw new Error(`請求書${i + 1}の端数処理が不正です`)
    const lines: Line[] = x.lines.map((l, j) => {
      const y = l as Record<string, unknown>
      if (typeof y !== 'object' || y === null) throw new Error(`明細${j + 1}が不正です`)
      const { quantity, unitPriceYen, taxRate } = y
      if (typeof quantity !== 'number' || !Number.isFinite(quantity) || Math.abs(quantity) > 1e9)
        throw new Error(`明細${j + 1}の数量が不正です`)
      if (typeof unitPriceYen !== 'number' || !Number.isFinite(unitPriceYen) || Math.abs(unitPriceYen) > 1e11)
        throw new Error(`明細${j + 1}の単価が不正です`)
      if (Math.abs(quantity * unitPriceYen) > MAX_LINE_YEN) throw new Error(`明細${j + 1}の金額が大きすぎます`)
      if (!TAX_RATES.includes(taxRate as TaxRate)) throw new Error(`明細${j + 1}の税率が不正です`)
      return { description: str(y.description, '品名'), quantity, unitPriceYen, taxRate: taxRate as TaxRate }
    })
    return {
      id: str(x.id, 'ID'),
      number: str(x.number, '請求番号'),
      issueDate: dateStr(x.issueDate, '請求日'),
      dueDate: dateStr(x.dueDate, '支払期限'),
      clientName: str(x.clientName, '取引先'),
      notes: str(x.notes, '備考'),
      rounding: x.rounding as Rounding,
      lines,
    }
  })
  return { version: 1, issuer, invoices }
}
